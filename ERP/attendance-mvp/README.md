# Maple Grove attendance MVP

A teacher attendance prototype with a photo-to-draft review flow and manual editing. It uses fictional students.

## Start the migrated app locally

Requirements are Docker Desktop and Node.js 24 or newer.

In PowerShell, from this folder, start PostgreSQL and FastAPI:

```powershell
docker compose up -d --build --wait
```

In a second PowerShell window:

```powershell
Set-Location frontend
npm install
npm run build
npm run start -- --port 3000
```

Open http://127.0.0.1:3000. The landing page links to the teacher workspace at /attendance. The web app proxies /api requests to FastAPI. PostgreSQL is available only on the private Compose network. The API publishes on loopback port 8787.

To stop the web app, press Ctrl+C in its PowerShell window. Stop the API and database with docker compose down from the project folder. This keeps the local PostgreSQL volume.

## Current implementation

- Web: Next.js App Router, React, TypeScript, Node.js.
- API and OCR: FastAPI with Python 3.12, Pillow image validation, and Tesseract local OCR.
- Database: PostgreSQL 18, with versioned SQL startup migrations.
- Attendance: JPG/PNG upload, draft creation, editable attendance statuses, manual entry, teacher confirmation, and session persistence.
- Styling: premium Maple Grove palette in evergreen, warm ivory, soft sage, and muted brass across the responsive landing and attendance pages.

The legacy static and SQLite demo remains in frontend/index.html, frontend/app.js, and backend/server.py for reference. The production app uses frontend/app and backend/app.py.

## Demo boundaries

The API currently serves one fictional class roster through browser session cookies. It does not yet include school accounts, teacher authentication, tenant membership, per-class permissions, private object storage, or a durable extraction queue. Keep the app local and use synthetic records. The PostgreSQL service is a local Compose database, not a managed production database.

Cloud vision stays disabled unless ATTENDANCE_ALLOW_VISION=1 and OPENAI_API_KEY are set for the API. In cloud mode, a teacher must acknowledge the upload notice and review each proposed mark before confirmation. Live provider accuracy has not been verified.

## Production readiness

The selected target stack is now running locally. Real school deployment still needs OIDC identity, school and class authorization, private image storage with approved retention, durable background jobs, managed hosting, security and accessibility review, backup and restore evidence, and school approval. See PRODUCTION-PLAN.md and SECURITY.md.
