# AI-assisted attendance · Production plan

## Goal and release gates

A teacher selects an assigned class and date, sends a photo of a completed paper register, reviews uncertain cells, and confirms the register. The first classroom trial should compare it with manual entry using the same registers. Proposal: median confirmed time under two minutes on a 30-student roster, no wrong-class writes, and no record changes before confirmation. Measure extraction accuracy and manual corrections separately from saved attendance accuracy. Start with a printed sheet containing stable roll IDs and three clear marks; record unsupported formats before expanding.

| Gate | Owner | Evidence |
| --- | --- | --- |
| Local demo | Frontend and backend agents | Sample → editable draft → confirm → restart persistence |
| Demo review | Independent QA/security agent | Negative validation, duplicate/conflict, keyboard and viewport findings |
| Pilot design | Product & Design founder | Representative teachers, accepted register format, measurements, school-approved data flow and retention |
| Production implementation | Engineering founder | Secure auth, scoped writes, retryable worker, audit trail, restore exercise, operational runbook |
| Release approval | Both founders and school sponsor | QA approves technical gate; founders and school sponsor approve live data and support ownership |

## Current implementation status (2026-12-03)

The local migration has been implemented and is running at `http://127.0.0.1:3000` with the API at `http://127.0.0.1:8787`. The production target below is the selected architecture; this local Compose stack is an MVP/demo implementation and is not approved for real student data.

- Web: Next.js App Router, TypeScript, React, Node.js runtime. The landing page is `/`; the teacher workflow is `/attendance`.
- API: FastAPI in a separate Python container, with the same-origin Next.js API proxy.
- Database: PostgreSQL 18 in Docker Compose with a persisted local volume and startup SQL migration.
- Workflow: sample, manual, and photo drafts; teacher review and explicit confirmation; saved attendance in Postgres. Photo analysis can use local OCR; cloud vision is off by default.
- Validation already completed by the assigned agents: frontend production build/type validation; backend container readiness and synthetic-data checks for schema startup, draft flow, session isolation, stale draft conflicts, concurrent confirmation, and retry behavior. Independent security/UX review is pending.
- Known release gap: demo uses one fictional roster and browser session tokens, without school identity, multi-tenant access controls, or production hosting. Use fictional data only.

## Target production stack (selected 2026-12-03)

The selected production target is Next.js on Node.js, FastAPI, and PostgreSQL. Production services and controls below remain future work unless marked implemented in the status section above.

- **Web and backend-for-frontend:** Next.js App Router with TypeScript and React, running on the Node.js LTS runtime. Browser code talks only to same-origin Next.js routes; it never receives database credentials or calls PostgreSQL directly.
- **API and workers:** FastAPI on Python 3.12, packaged as a separate service. The API owns authorization, business rules, validation, audit events, and transactions. Extraction runs in a separate worker so slow image processing does not block web requests.
- **Database:** Managed PostgreSQL 18 for the pilot, with SQLAlchemy 2 async access and Alembic migrations. Add tenant-scoped foreign keys, unique keys, indexes, transaction boundaries, and a tested backup/restore procedure. Use a connection pooler and bounded pool sizes.
- **Identity:** OpenID Connect identity provider, with server-side web sessions and short-lived access tokens validated by FastAPI. Map the verified subject to active school memberships and class assignments in the database. Provider selection and claim mapping are a deployment decision; do not ship a permissive mock-auth mode to a live environment.
- **Photo storage:** Private, encrypted object storage with short-lived access, bounded upload sizes, image decoding/re-encoding in an isolated worker, metadata stripping, and school-approved automatic deletion. Do not store photos in public web assets or logs.
- **Async jobs:** A durable managed queue with retries, idempotency keys, dead-letter handling, and per-school concurrency limits. The exact provider depends on hosting choice. Attendance writes remain transactional in PostgreSQL and require teacher confirmation.
- **Operations:** Separate web, API, and worker containers; TLS at the edge; secrets manager; structured redacted logs; metrics and alerts; dependency and image scanning; rollbackable migrations; documented incident and recovery procedures. Docker Compose is for local development, not production deployment.
- **Integrations:** WhatsApp Business remains a later, gated integration. Validate Meta signatures on raw webhook bytes, deduplicate message IDs, pair senders to verified teacher accounts, and send an authenticated review link. A WhatsApp message or AI result never confirms attendance by itself.

### Production release gates

Before any school data is used: select hosting and identity providers with the school; approve data processing, retention, deletion and support access; implement school/teacher/class authorization on every operation; complete security and accessibility review; run migration, backup restore, upload-abuse and concurrency checks; measure load at the pilot's expected peak; and record school sponsor approval. Until then, use fictional data only.

### Migration sequence

1. Complete independent QA/security review of the local migration and resolve findings.
2. Design the school tenancy and authorization model; add OIDC login, memberships, class assignments and actor-bound audit records.
3. Replace the demo schema/startup migration with versioned Alembic migrations and add schools, memberships, classes, students, sessions, records, audit events and upload jobs.
4. Move photo processing to private object storage and a durable asynchronous worker; preserve review-before-confirm.
5. Add CI, production container hardening, secrets handling, observability, retention jobs and backup/restore evidence.
6. Run a synthetic-data pilot rehearsal and independent QA/security review before enabling real records.

## Capacity and scaling

Use connection pooling, bounded worker concurrency, queue back-pressure, per-school quotas, and cursor pagination. Load-test at 1x and 3x the measured pilot morning peak. Record upload throughput, queue age, extraction latency, confirmation latency, retry rate and correction rate. Set SLOs only after representative school traffic is measured.

## Data model

Schools, memberships, class assignments, roster enrollments, attendance sessions, attendance records, upload jobs and attendance audit events. Key attendance sessions by school, section and date. Key records by session and student. Commit confirmation and audit events in one transaction with actor, source and before/after status. Enforce optimistic concurrency on session versions.

## WhatsApp Business rollout

1. Configure a Meta WhatsApp Business Platform test number and test recipient. Keep app secret and token server-side. Register a public HTTPS webhook in a separate staging service. Keep the local preview on loopback.
2. On webhook verification, validate the configured verify token. On incoming deliveries, validate the signature against raw bytes before parsing. Validate expected business account and phone number IDs. Deduplicate by inbound message ID, durably queue validated jobs and acknowledge promptly.
3. Link the sender to a teacher through a short-lived pairing flow initiated by a signed-in teacher. School-side membership and class assignments decide access on every draft and write. A phone number alone is insufficient. Ask the teacher to select an authorized class and date if context is missing. Treat chat and photo text as untrusted data.
4. Resolve the attachment from its Meta media ID through the authorized Graph API. Fetch only from expected Meta hosts, apply short timeouts and byte/pixel limits, decode in an isolated worker, strip metadata and expire the source. Use the same extraction and draft validation as browser uploads.
5. Reply privately with a non-sensitive status and an expiring link to the authenticated ERP draft. The teacher corrects and confirms in the ERP. After commit, send a summary such as “Attendance saved for your class” with counts if the school permits. Keep names and per-student statuses in the ERP. Apply Meta messaging window and template requirements before sending follow-ups.
6. Test with synthetic data and a Meta test recipient. Cover retries, duplicate delivery, revoked sender, expired review link, wrong class/date, ambiguous marks and provider failure. Move to a real number only after the school approves WhatsApp and the data processors, and the pilot gates in SECURITY.md pass.

## First work items

1. Product & Design defines the supported sheet and labels a synthetic set of clear, skewed, blurred and incomplete forms. Engineering exposes a structured extraction contract with an explicit unknown state.
2. Engineering replaces demo access with organization membership and teacher assignments, and implements queued extraction and audit-backed confirmation. QA verifies isolation, concurrency and restore.
3. Product & Design validates reviewer usability and decides what teachers can see in WhatsApp. Engineering implements a staging webhook and the pairing flow. QA checks retry, privacy and sender revocation.
4. Both founders review authenticated staging evidence before scheduling a school pilot.

## References

- [WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/about-the-platform)
- [Meta webhook setup and authentication](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/)
- [OpenAI image inputs](https://developers.openai.com/api/docs/guides/images-vision)
- [Amazon Textract document and table best practices](https://docs.aws.amazon.com/textract/latest/dg/textract-best-practices.html)

