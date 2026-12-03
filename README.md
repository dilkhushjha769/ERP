# ERP

School ERP MVP repository. The current attendance project is a loopback-only demo using fictional records.

## Attendance MVP

- Web: Next.js App Router, TypeScript, React, and Node.js.
- API: FastAPI on Python 3.12.
- Database: PostgreSQL 18 using Docker Compose for local development.
- Workflow: synthetic register upload and local OCR, sample/manual entry, teacher review, correction, and confirmation.
- Visual theme: premium Maple Grove evergreen, warm ivory, soft sage, and muted brass.
- WhatsApp integration is not implemented.

See [the architecture and folder map](ERP/attendance-mvp/ARCHITECTURE.md), [the production plan](ERP/attendance-mvp/PRODUCTION-PLAN.md), and [the security release gates](ERP/attendance-mvp/SECURITY.md).

Local project location: `D:\ERP\ERP\attendance-mvp`.

The local demo is not ready for real student data or a school pilot. Teacher authentication, school/class authorization, private storage, queued OCR, audit trails, production hosting, restore evidence, accessibility and accuracy/load validation, and school approval remain required.
