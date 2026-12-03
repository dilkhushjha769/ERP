"""PostgreSQL storage for the fictional attendance API."""

import secrets
from pathlib import Path

from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from server import DRAFT_AGE, SESSION_AGE, RequestError, digest

MIGRATIONS = Path(__file__).resolve().parent / "migrations"


class PostgresStore:
    def __init__(self, database_url):
        self.pool = AsyncConnectionPool(
            database_url,
            min_size=1,
            max_size=10,
            timeout=5,
            open=False,
            kwargs={
                "connect_timeout": 5,
                "options": "-c statement_timeout=5000 -c lock_timeout=4000",
            },
        )

    async def open(self):
        await self.pool.open(wait=True, timeout=10)
        async with self.pool.connection() as db:
            await db.execute("SELECT pg_advisory_xact_lock(734276751921780244)")
            await db.execute("""
                CREATE TABLE IF NOT EXISTS attendance_schema_migrations (
                    version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
                )
            """)
            cursor = await db.execute("SELECT version FROM attendance_schema_migrations")
            installed = {row[0] for row in await cursor.fetchall()}
            for migration in sorted(MIGRATIONS.glob("*.sql")):
                if migration.name not in installed:
                    await db.execute(migration.read_text(encoding="utf-8-sig"))
                    await db.execute("INSERT INTO attendance_schema_migrations (version) VALUES (%s)", (migration.name,))

    async def close(self):
        await self.pool.close()

    async def ready(self):
        async with self.pool.connection() as db:
            await db.execute("SELECT 1 FROM attendance_sessions LIMIT 1")

    async def get_session(self, sid):
        async with self.pool.connection() as db:
            cursor = await db.execute(
                "SELECT csrf, saved_marks FROM attendance_sessions WHERE id = %s AND expires > now()",
                (sid,),
            )
            return await cursor.fetchone()

    async def create_session(self):
        session, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        async with self.pool.connection() as db:
            # Prune a bounded batch and avoid waiting on a request actively using a session.
            await db.execute("""
                DELETE FROM attendance_sessions WHERE id IN (
                    SELECT id FROM attendance_sessions WHERE expires <= now()
                    ORDER BY expires LIMIT 50 FOR UPDATE SKIP LOCKED
                )
            """)
            await db.execute("""
                INSERT INTO attendance_sessions (id, csrf, expires)
                VALUES (%s, %s, now() + make_interval(secs => %s))
            """, (digest(session), csrf, SESSION_AGE))
        return session, csrf

    async def create_draft(self, sid):
        draft = secrets.token_urlsafe(24)
        async with self.pool.connection() as db:
            cursor = await db.execute("""
                SELECT revision, saved_marks FROM attendance_sessions
                WHERE id = %s AND expires > now() FOR UPDATE
            """, (sid,))
            active = await cursor.fetchone()
            if active is None:
                raise RequestError(403, "Reload the page to start a local session.")
            revision, saved_marks = active
            await db.execute("DELETE FROM attendance_drafts WHERE session_id = %s AND expires <= now()", (sid,))
            cursor = await db.execute("SELECT COUNT(*) FROM attendance_drafts WHERE session_id = %s", (sid,))
            if (await cursor.fetchone())[0] >= 40:
                raise RequestError(429, "Too many drafts. Wait for an old draft to expire.")
            await db.execute("""
                INSERT INTO attendance_drafts (id, session_id, expires, revision)
                VALUES (%s, %s, now() + make_interval(secs => %s), %s)
            """, (draft, sid, DRAFT_AGE, revision))
        return draft, saved_marks

    async def reserve_vision(self, sid):
        async with self.pool.connection() as db:
            cursor = await db.execute("""
                UPDATE attendance_sessions SET last_vision = now()
                WHERE id = %s AND expires > now()
                AND (last_vision IS NULL OR last_vision <= now() - interval '15 seconds')
            """, (sid,))
            if not cursor.rowcount:
                raise RequestError(429, "Wait 15 seconds before requesting another photo draft.")

    async def discard_draft(self, sid, draft_id):
        async with self.pool.connection() as db:
            await db.execute("DELETE FROM attendance_drafts WHERE session_id = %s AND id = %s AND confirmed_marks IS NULL", (sid, draft_id))

    async def confirm(self, sid, draft_id, marks):
        async with self.pool.connection() as db:
            cursor = await db.execute("""
                SELECT revision FROM attendance_sessions
                WHERE id = %s AND expires > now() FOR UPDATE
            """, (sid,))
            session = await cursor.fetchone()
            cursor = await db.execute("""
                SELECT revision, confirmed_marks FROM attendance_drafts
                WHERE id = %s AND session_id = %s AND expires > now()
            """, (draft_id, sid))
            draft = await cursor.fetchone()
            if session is None or draft is None:
                raise RequestError(404, "The draft is unavailable or expired. Create another draft.")
            draft_revision, confirmed = draft
            if confirmed is not None:
                if confirmed != marks:
                    raise RequestError(409, "This draft was already saved with different marks.")
                return
            if draft_revision != session[0]:
                raise RequestError(409, "Attendance changed since this draft was created. Create a fresh draft.")
            await db.execute("""
                UPDATE attendance_sessions SET saved_marks = %s, revision = revision + 1 WHERE id = %s
            """, (Jsonb(marks), sid))
            await db.execute("""
                UPDATE attendance_drafts SET confirmed_marks = %s WHERE id = %s AND session_id = %s
            """, (Jsonb(marks), draft_id, sid))
