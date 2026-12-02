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

## What is planned

React + TypeScript, Vite, FastAPI, PostgreSQL, and a durable processing queue are proposed for a future pilot. The present local demo does not use those technologies. WhatsApp is planned only. Live cloud vision has not been exercised because no key is configured.

## Verification

Six backend tests pass. Two synthetic printed registers were recognized locally. The provider adapter has mocked tests. Live provider accuracy and handwriting accuracy remain unverified.
