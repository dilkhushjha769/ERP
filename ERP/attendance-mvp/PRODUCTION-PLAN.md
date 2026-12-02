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

## Stack and scaling

The local preview uses separate HTML/CSS/JavaScript and Python processes/files, with SQLite persistence and an optional server-side vision provider. Keep one origin for browser requests. Use fictional data locally.

For the pilot, use React + TypeScript (Vite), FastAPI, PostgreSQL, a managed durable queue and a separate Python OCR worker. Choose existing team infrastructure for private object storage and a queue with retry and dead-letter support. Deploy the API and worker independently. A modular monolith with one shared database keeps a two-person team’s operational load manageable. Keep the model interface provider-neutral, with a candidate comparison using school-approved synthetic fixtures; test substitutions, blank cells, handwriting and skew before deciding. Use connection pooling, bounded job concurrency, per-school rate limits and expiry. Keep image processing out of the web request path.

Data model: schools, memberships, class assignments, roster enrollments, attendance sessions, attendance records, upload jobs and attendance audit events. Key attendance sessions by school, section and date. Key records by session and student. Write confirmation and audit events in one transaction, including actor, source and before/after status. Enforce optimistic concurrency on session versions. Index school, section and date for register reads; use cursor pagination for history. Load-test simulated morning bursts at 1× and 3× measured pilot traffic. Example only: 100 teachers uploading in 10 minutes averages 10 jobs/minute, with possible bursts above that. Measure queue age, extraction latency, duplicate rate, errors and correction rate before setting SLOs.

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

