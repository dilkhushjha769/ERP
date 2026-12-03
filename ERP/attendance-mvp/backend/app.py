"""FastAPI application for the Maple Grove synthetic attendance demo."""

import asyncio
from contextlib import asynccontextmanager
import hmac
from io import BytesIO
import json
import os
import re

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from psycopg import Error as PostgresError
from psycopg_pool import PoolTimeout
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

from postgres_store import PostgresStore
from server import (
    ATTENDANCE_DATE, CLASS_NAME, COOKIE, IMAGE_LIMIT, SAMPLE_MARKS,
    SESSION_AGE, STATUSES, STUDENTS, VISION_TYPES, RequestError, Vision,
    digest, rows_for, validate_rows,
)


def postgres_loop_factory():
    """Use a selector-backed loop for psycopg on Windows and Linux."""
    return asyncio.SelectorEventLoop()


def env_values(name, default):
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]


def safe_photo(mime, photo):
    expected_format = {"image/png": "PNG", "image/jpeg": "JPEG"}[mime]
    try:
        with Image.open(BytesIO(photo), formats=[expected_format]) as image:
            width, height = image.size
            if max(width, height) > 4096 or width * height > 12_000_000 or getattr(image, "n_frames", 1) != 1:
                raise ValueError("Unsupported dimensions or frame count")
            image.load()
            normalized = ImageOps.exif_transpose(image)
            if normalized.mode != "RGB":
                rgba = normalized.convert("RGBA")
                normalized = Image.new("RGB", rgba.size, "white")
                normalized.paste(rgba, mask=rgba.getchannel("A"))
            else:
                clean = Image.new("RGB", normalized.size)
                clean.paste(normalized)
                normalized = clean
            output = BytesIO()
            normalized.save(output, format="PNG")
    except (ValueError, OSError, SyntaxError, Image.DecompressionBombError, UnidentifiedImageError):
        raise RequestError(422, "Choose a valid, single-frame JPEG or PNG within 4,096 pixels per side and 12 megapixels.") from None
    return "image/png", output.getvalue()


def session_key(request):
    value = request.cookies.get(COOKIE, "")
    return digest(value) if re.fullmatch(r"[A-Za-z0-9_-]{43}", value) else ""


def media_type(request):
    return request.headers.get("content-type", "").split(";", 1)[0].strip().lower()


async def read_body(request, limit):
    lengths = request.headers.getlist("content-length")
    if len(lengths) > 1 or (lengths and not re.fullmatch(r"[0-9]{1,10}", lengths[0])):
        raise RequestError(400, "Invalid content length.")
    if lengths and int(lengths[0]) > limit:
        raise RequestError(413, "The upload is too large.")
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > limit:
            raise RequestError(413, "The upload is too large.")
        data.extend(chunk)
    return bytes(data)


async def read_json(request):
    if media_type(request) != "application/json":
        raise RequestError(415, "Use JSON for this request.")
    try:
        payload = json.loads(await read_body(request, 8192))
    except (UnicodeError, ValueError, RecursionError):
        raise RequestError(400, "Enter a valid JSON object.") from None
    if not isinstance(payload, dict):
        raise RequestError(400, "Enter a valid JSON object.")
    return payload


async def authorize(request):
    sid = session_key(request)
    session = await request.app.state.store.get_session(sid)
    token = request.headers.get("X-Attendance-Token", "")
    if session is None or not token.isascii() or not hmac.compare_digest(token, session[0]):
        raise RequestError(403, "Reload the page to start a local session.")
    return sid


@asynccontextmanager
async def lifespan(app):
    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        raise RuntimeError("DATABASE_URL must be set.")
    store = PostgresStore(database_url)
    try:
        await store.open()
        app.state.store = store
        app.state.vision = Vision()
        app.state.cookie_secure = os.environ.get("ATTENDANCE_COOKIE_SECURE") == "1"
        yield
    finally:
        await store.close()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=env_values("ATTENDANCE_ALLOWED_HOSTS", "localhost,127.0.0.1,api,backend"),
    www_redirect=False,
)


@app.middleware("http")
async def protect_browser_requests(request, call_next):
    origin = request.headers.get("origin")
    if (origin and origin not in env_values("ATTENDANCE_ALLOWED_ORIGINS", "http://localhost:8787,http://127.0.0.1:8787")) or request.headers.get("sec-fetch-site") == "cross-site":
        response = JSONResponse({"error": "Open the request from the attendance app."}, status_code=403)
    else:
        response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
    return response


@app.exception_handler(RequestError)
async def request_error(request, exc):
    return JSONResponse({"error": exc.message}, status_code=exc.status)


@app.exception_handler(PostgresError)
@app.exception_handler(PoolTimeout)
async def database_error(request, exc):
    return JSONResponse({"error": "Attendance storage is temporarily unavailable."}, status_code=503)


@app.get("/api/health")
async def health(request: Request):
    await request.app.state.store.ready()
    return {"ok": True}


@app.get("/api/config")
async def config(request: Request):
    store = request.app.state.store
    vision = request.app.state.vision
    existing = await store.get_session(session_key(request))
    cookie, csrf = (None, existing[0]) if existing else await store.create_session()
    response = JSONResponse({
        "className": CLASS_NAME,
        "attendanceDate": ATTENDANCE_DATE,
        "students": [{"id": key, "name": name} for key, name in STUDENTS.items()],
        "statuses": STATUSES,
        "csrfToken": csrf,
        "ocrAvailable": bool(vision.key or vision.local),
        "ocrMode": "cloud" if vision.key else "local" if vision.local else "off",
    })
    if cookie:
        response.set_cookie(COOKIE, cookie, max_age=SESSION_AGE, path="/",
                            httponly=True, samesite="strict", secure=request.app.state.cookie_secure)
    return response


@app.get("/api/attendance")
async def attendance(request: Request):
    session = await request.app.state.store.get_session(session_key(request))
    if session is None:
        raise RequestError(403, "Reload the page to start a local session.")
    return {"attendanceDate": ATTENDANCE_DATE, "rows": rows_for(session[1]) if session[1] else []}


@app.post("/api/drafts", status_code=201)
async def drafts(request: Request):
    sid = await authorize(request)
    store, vision = request.app.state.store, request.app.state.vision
    mime = media_type(request)
    if mime == "application/json":
        payload = await read_json(request)
        if set(payload) == {"sample"} and payload["sample"] is True:
            source, marks = "sample", SAMPLE_MARKS
            draft, _ = await store.create_draft(sid)
        elif set(payload) == {"manual"} and payload["manual"] is True:
            source = "manual"
            draft, saved = await store.create_draft(sid)
            marks = saved or {}
        else:
            raise RequestError(400, "Choose a photo, sample register, or manual entry.")
    elif mime in VISION_TYPES:
        if not (vision.key or vision.local):
            raise RequestError(503, "Photo reading is unavailable. Enter attendance manually instead.")
        if vision.key and request.headers.get("X-Attendance-Cloud-Consent") != "1":
            raise RequestError(403, "Acknowledge cloud processing before reading a photo.")
        photo = await read_body(request, IMAGE_LIMIT)
        await store.reserve_vision(sid)
        draft, _ = await store.create_draft(sid)
        try:
            output_type, normalized = await run_in_threadpool(safe_photo, mime, photo)
            marks = await run_in_threadpool(vision.read_marks, output_type, normalized)
        except RequestError:
            await store.discard_draft(sid, draft)
            raise
        source = "vision"
    else:
        raise RequestError(415, "Choose a JPEG or PNG photo, or use the fictional sample.")
    return {"draftId": draft, "source": source, "rows": rows_for(marks)}


@app.post("/api/confirm")
async def confirm(request: Request):
    sid = await authorize(request)
    payload = await read_json(request)
    draft = payload.get("draftId")
    if set(payload) != {"draftId", "rows"} or not isinstance(draft, str) or not re.fullmatch(r"[A-Za-z0-9_-]{32}", draft):
        raise RequestError(400, "Choose a valid attendance draft.")
    marks = validate_rows(payload["rows"])
    await request.app.state.store.confirm(sid, draft, marks)
    return {"saved": True, "attendanceDate": ATTENDANCE_DATE, "rows": rows_for(marks)}
