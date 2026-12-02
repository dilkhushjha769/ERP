import base64
import io
import json
import os
import unittest
from http.client import HTTPResponse
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from server import ATTENDANCE_DATE, IMAGE_LIMIT, SAMPLE_MARKS, Handler, RequestError, Store, Vision


PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+9Z/kAAAAASUVORK5CYII=")


class TestStream:
    def __init__(self, incoming):
        self.incoming = incoming
        self.outgoing = io.BytesIO()

    def settimeout(self, seconds):
        pass

    def makefile(self, *args):
        return io.BytesIO(self.incoming)

    def sendall(self, data):
        self.outgoing.write(data)


class AttendanceTest(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        with patch.dict(os.environ, {"ATTENDANCE_ALLOW_VISION": "0", "ATTENDANCE_LOCAL_OCR": "0"}):
            self.server = SimpleNamespace(hosts={"127.0.0.1:8787"}, store=Store(Path(self.temp.name) / "test.sqlite3"), vision=Vision())

    def request(self, path, method="GET", payload=None, auth=None, headers=None):
        request_headers = {"Host": "127.0.0.1:8787", **(headers or {})}
        if isinstance(payload, dict):
            request_headers["Content-Type"] = "application/json"
            payload = json.dumps(payload).encode()
        if auth:
            request_headers.update({"Cookie": auth[0], "X-Attendance-Token": auth[1]})
        if payload is not None:
            request_headers["Content-Length"] = str(len(payload))
        header_lines = [f"{method} {path} HTTP/1.1", *(f"{name}: {value}" for name, value in request_headers.items())]
        request_data = ("\r\n".join(header_lines) + "\r\n\r\n").encode() + (payload or b"")
        channel = TestStream(request_data)
        Handler(channel, ("127.0.0.1", 0), self.server)
        response = HTTPResponse(TestStream(channel.outgoing.getvalue()))
        response.begin()
        body = response.read()
        if response.getheader("Content-Type", "").startswith("application/json"):
            body = json.loads(body)
        return response.status, body, dict(response.getheaders())

    def session(self):
        status, config, headers = self.request("/api/config")
        self.assertEqual(status, 200)
        self.assertIn("HttpOnly; SameSite=Strict", headers["Set-Cookie"])
        self.assertFalse(config["ocrAvailable"])
        return headers["Set-Cookie"].split(";", 1)[0], config["csrfToken"]

    def draft(self, auth):
        status, draft, _ = self.request("/api/drafts", "POST", {"sample": True}, auth)
        self.assertEqual(status, 201)
        return draft

    def confirmation(self, draft):
        return {"draftId": draft["draftId"], "rows": [{"id": key, "status": status} for key, status in SAMPLE_MARKS.items()]}

    def test_draft_requires_confirmation_and_same_session(self):
        owner, other = self.session(), self.session()
        draft = self.draft(owner)
        self.assertEqual(self.request("/api/attendance", auth=owner)[1]["rows"], [])
        confirmation = self.confirmation(draft)
        self.assertEqual(self.request("/api/confirm", "POST", confirmation, other)[0], 404)
        self.assertEqual(self.request("/api/confirm", "POST", confirmation)[0], 403)
        status, saved, _ = self.request("/api/confirm", "POST", confirmation, owner)
        self.assertEqual(status, 200)
        self.assertEqual(saved["attendanceDate"], ATTENDANCE_DATE)
        self.assertEqual(saved["rows"], draft["rows"])
        self.assertEqual(self.request("/api/attendance", auth=other)[1]["rows"], [])

    def test_confirmation_is_idempotent_and_rejects_stale_drafts(self):
        owner = self.session()
        first, stale = self.draft(owner), self.draft(owner)
        confirmation = self.confirmation(first)
        self.assertEqual(self.request("/api/confirm", "POST", confirmation, owner)[0], 200)
        self.assertEqual(self.request("/api/confirm", "POST", confirmation, owner)[0], 200)
        self.assertEqual(self.request("/api/confirm", "POST", self.confirmation(stale), owner)[0], 409)
        confirmation["rows"][0]["status"] = "Late"
        self.assertEqual(self.request("/api/confirm", "POST", confirmation, owner)[0], 409)

    def test_browser_can_open_home_from_an_external_link(self):
        headers = {
            "Sec-Fetch-Site": "cross-site",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Dest": "document",
        }
        self.assertEqual(self.request("/", headers=headers)[0], 200)
        self.assertEqual(self.request("/api/config", headers=headers)[0], 403)
        self.assertEqual(self.request("/", headers={**headers, "Sec-Fetch-Dest": "iframe"})[0], 403)

    def test_browser_origin_and_unapproved_roster_rejected(self):
        owner = self.session()
        self.assertEqual(self.request("/api/config", headers={"Host": "unapproved.invalid"})[0], 403)
        self.assertEqual(self.request("/api/drafts", "POST", {"sample": True}, owner, {"Origin": "https://unapproved.invalid"})[0], 403)
        payload = self.confirmation(self.draft(owner))
        payload["rows"][0]["id"] = "unrecognized"
        self.assertEqual(self.request("/api/confirm", "POST", payload, owner)[0], 422)

    def test_vision_off_by_default_and_mocked_validation(self):
        owner = self.session()
        self.assertEqual(self.request("/api/drafts", "POST", PNG, owner, {"Content-Type": "image/png"})[0], 503)
        self.server.vision.key = "test-placeholder"
        image_headers = {"Content-Type": "image/png"}
        self.assertEqual(self.request("/api/drafts", "POST", b"text", owner, image_headers)[0], 422)
        self.assertEqual(self.request("/api/drafts", "POST", b"0" * (IMAGE_LIMIT + 1), owner, image_headers)[0], 413)
        self.assertEqual(self.request("/api/drafts", "POST", PNG, owner, {"Content-Type": "image/gif"})[0], 415)
        with patch.object(self.server.vision, "extract", return_value={"s1": "Present"}):
            status, draft, _ = self.request("/api/drafts", "POST", PNG, owner, image_headers)
        self.assertEqual(status, 201)
        self.assertEqual(draft["source"], "vision")
        self.assertIsNone(draft["rows"][1]["status"])
        self.assertEqual(self.request("/api/attendance", auth=owner)[1]["rows"], [])

    def test_vision_uses_strict_structured_output_and_checks_the_reply(self):
        vision = self.server.vision
        vision.key = "test-placeholder"
        marks = {**SAMPLE_MARKS, "s2": None}

        def answer(data):
            payload = {"status": "completed", "output": [{"type": "message", "content": [{
                "type": "output_text", "text": json.dumps(data),
            }]}]}
            return io.BytesIO(json.dumps(payload).encode())

        with patch.object(vision.opener, "open", return_value=answer(marks)) as provider:
            self.assertEqual(vision.read_marks("image/png", PNG), marks)
        request = provider.call_args.args[0]
        self.assertEqual(request.full_url, "https://api.openai.com/v1/responses")
        body = json.loads(request.data)
        self.assertFalse(body["store"])
        self.assertTrue(body["text"]["format"]["strict"])
        self.assertEqual(body["input"][0]["content"][0]["image_url"], "data:image/png;base64," + base64.b64encode(PNG).decode())
        with patch.object(vision.opener, "open", return_value=answer({**marks, "unexpected": "Present"})):
            with self.assertRaises(RequestError) as failure:
                vision.read_marks("image/png", PNG)
            self.assertEqual(failure.exception.status, 502)


if __name__ == "__main__":
    unittest.main()
