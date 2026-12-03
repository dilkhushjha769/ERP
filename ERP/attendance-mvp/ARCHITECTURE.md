# Attendance MVP architecture

Local project location: `D:\ERP\ERP\attendance-mvp`.

## Current implementation

- Browser UI: HTML, CSS, and vanilla JavaScript, served by the Python backend. It uses the Maple Grove colors `#13685D`, `#142938`, `#F3F6F6`, and `#E2F3EC`.
- Server: Python standard library HTTP server and `urllib`, bound to loopback for local use.
- Persistence: SQLite, with local database files ignored by Git.
- Printed register extraction: Tesseract on PATH. It matches the expected class/date and known roster. Unclear rows remain blank.
- Optional cloud vision: OpenAI Responses API. The server reads the API key from its environment. The browser shows a disclosure and requires an acknowledgement before sending a photo. The teacher reviews and confirms before attendance is saved.
- Workflow: Upload a JPG/PNG, create a draft, edit any status, confirm, then view the saved session. Manual entry and editing an existing session are supported.

## Folder map

```text
attendance-mvp/
├── backend/
│   ├── server.py
│   └── test_server.py
├── frontend/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── .gitignore
├── PRODUCTION-PLAN.md
├── README.md
├── SECURITY.md
├── Sample-Register.png
├── Start-AI.ps1
└── Start-Local.ps1
```

`backend/.local/attendance.sqlite3` is generated local data and must stay untracked.

## Run locally

- `./Start-Local.ps1` starts local OCR mode.
- `./Start-AI.ps1` starts optional OpenAI vision mode and asks for the key in hidden input.
- Open the printed loopback URL in a browser.

Use fictional records for demos. Cloud vision sends the selected image to OpenAI only after the in-app disclosure is checked. Teacher confirmation is required before saving.

## Current demo versus selected target

The current local app is still the HTML/CSS/vanilla JavaScript frontend plus Python standard-library server and SQLite described above. It is for fictional-data walkthroughs only. WhatsApp is not implemented and live model use is unverified.

The selected production target is:

- Next.js App Router with TypeScript/React, running on Node.js LTS, as the web UI and same-origin backend-for-frontend.
- FastAPI on Python 3.12 as a separately deployed API and isolated extraction worker.
- Managed PostgreSQL 18 with SQLAlchemy 2, Alembic migrations, school-scoped constraints and transactional audit events.
- OIDC-based identity with server-side sessions and API token validation. Hosting and identity providers still need selection with the school.
- Private object storage and a durable queue for photo processing; both must use school-approved retention and access policies.
- TLS, managed secrets, redacted observability, backup/restore drills, dependency scanning, rate limits and explicit school/class authorization.

This target is selected but not yet implemented in the local app. No real student information should be used until the production release gates in SECURITY.md and PRODUCTION-PLAN.md have passed and the school sponsor has approved the data flow.
## Verification

Six backend tests pass. Two synthetic printed registers were recognized locally. The provider adapter has mocked tests. Live provider accuracy and handwriting accuracy remain unverified.


