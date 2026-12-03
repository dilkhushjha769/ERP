# Attendance MVP architecture

Project location: D:\ERP\ERP\attendance-mvp.

## Running local stack

- Web app: Next.js App Router, React, and TypeScript on Node.js. The landing page is at / and the teacher workflow is at /attendance.
- Same-origin API routing: Next.js rewrites /api/* to the loopback FastAPI service.
- API: FastAPI on Python 3.12. It preserves the current local workflow contract, validates and normalizes images, supports local Tesseract OCR, and saves only after teacher confirmation.
- Database: PostgreSQL 18 in Docker Compose with a versioned SQL migration and a named local volume. The database is not exposed on a host port.
- The Compose API binds to 127.0.0.1:8787. The Next.js app binds to 127.0.0.1:3000.
- The premium Maple Grove palette is evergreen (#153F36, #176B5C), warm ivory (#F5F3EC, #FFFDF8), soft sage (#E8EFE8), and muted brass (#C49A5A). Status colors stay subdued and distinct for present, late, and absent.

## Folder map

```text
attendance-mvp/
├── backend/
│   ├── app.py
│   ├── postgres_store.py
│   ├── migrations/001_attendance.sql
│   ├── Dockerfile
│   └── server.py              # legacy SQLite demo
├── frontend/
│   ├── app/
│   │   ├── page.tsx           # landing hero
│   │   └── attendance/        # teacher workflow
│   ├── next.config.ts
│   ├── package.json
│   └── package-lock.json
├── compose.yaml
├── PRODUCTION-PLAN.md
├── README.md
└── SECURITY.md
```

## Attendance flow

The browser chooses a sample roster, enters marks manually, or selects a JPEG/PNG. The API checks file size and type, decodes and re-encodes a bounded single-frame image, and sends it through local Tesseract or the optional cloud vision adapter. Extraction returns suggested rows only. The teacher edits unclear values, acknowledges the review, and confirms. PostgreSQL stores the saved session, and retries are idempotent.

## Local verification

- Next.js production build and TypeScript validation passed.
- FastAPI and PostgreSQL 18 Compose services report healthy.
- Backend integration checks exercised schema startup, readiness, manual and sample drafts, local OCR on synthetic rows, session isolation, stale drafts, concurrent confirmation, and idempotent retries.
- Live cloud vision and handwriting accuracy remain unverified.

## Production controls still required

This local migration still uses one fictional roster and browser-session scope. It does not implement OIDC login, school memberships, teacher/class authorization, per-school database isolation, private object storage, durable asynchronous queues, or a production deployment. Use synthetic data only until those controls and the release gates in SECURITY.md and PRODUCTION-PLAN.md are complete.
