# Attendance MVP security and release review

**Review scope.** Teacher photographs a paper register, reviews a draft, and confirms a single class and date. Camera-based student identification is outside this feature. Treat the school, class, date and roster as server-owned data throughout.

## Release decision

| Release | Decision | Who signs off |
| --- | --- | --- |
| Local walkthrough with fictional records | Approved for a loopback-only fictional-data walkthrough after production build, live app/API/PostgreSQL checks, and independent synthetic end-to-end review. | Independent QA reviewed the live teacher flow; Engineering confirmed loopback binding and healthy Compose services. |
| Live OCR, WhatsApp or real school records | Hold until the controls and verification below are complete. | Engineering provides evidence, independent QA reviews it, Product & Design and the school sponsor approve a limited pilot. |

## Local verification evidence

- The independent reviewer exercised the running Next.js, FastAPI and PostgreSQL stack with a synthetic register image. It verified sample draft, local OCR with two unclear rows left blank, correction to a different status, explicit confirmation, identical retry, persistence in PostgreSQL, and isolation of a second browser session.
- The Next.js production build passed TypeScript validation. Docker Compose reported the API and database healthy; API health and frontend routes returned HTTP 200. PostgreSQL applied `001_attendance.sql`.
- The API is bound to loopback and PostgreSQL is only on the private Compose network. Mutation requests require a browser session and matching CSRF token. Image processing uses bounded size/type checks and decode/re-encode. Cloud vision is disabled by default; when configured, the browser consent header is required and the photo disclosure must be acknowledged.
- This review covers only fictional local data. Handwriting and broader-format accuracy, cloud-provider accuracy, authenticated teacher authorization, school separation, WhatsApp, performance at school scale, and production hosting remain unverified.

## Main security risks

| Risk | Required control | Evidence for pilot approval |
| --- | --- | --- |
| Teacher sees or edits another class or school | Authenticate each teacher and verify active school membership and class assignment on every read, draft, correction and confirmation. Derive identity and class context server-side. Scope database queries and constraints by school, class, student and date. | Automated matrix for two schools, two teachers and an unassigned class covers reads, writes and exports. Revoked assignments stop working immediately. |
| Unclear or misread handwritten marks | OCR produces a candidate only. Match rows against known roster identifiers, flag low confidence and duplicate or unmatched rows, and require explicit review. An unknown mark stays blank until a teacher classifies it. Scan instructions and OCR output are untrusted text. The model has zero write access. | Labeled fictional register set covers mixed lighting, handwriting, duplicate names, rotated photos and unknown marks. Publish row-match and status accuracy with actual denominators. Verify that ambiguous candidates cannot be silently committed. |
| Malformed or oversized image overloads the service | Authenticate before allowing uploads. Restrict types, verify file signatures and decode with a maintained library. Limit compressed bytes, decoded pixels and per-teacher throughput. Re-encode in an isolated worker and strip metadata. Keep originals private with a short school-approved retention period and remove them from caches, logs and analytics. | Tests cover oversized and malformed files, decode failure, metadata removal and automatic deletion. Private objects remain inaccessible after URL expiry. |
| Duplicate messages or approvals change one session twice | Use a unique tenant/channel/message key and database transaction for ingestion. Bind each review to teacher, class, date and draft version. Use expiring single-use approval and a deterministic retry response. Audit later corrections separately. | Duplicate deliveries and concurrent approvals yield one write. Changed or expired reviews require an updated confirmation. |
| Spoofed sender or leaked chat data | On Meta webhook notifications, verify the raw-body signature before parsing or queueing. Bind the business endpoint and preverified teacher account at enrollment, revoke lost numbers, and require sign-in through a short-lived review link before saving. Only download media referenced by verified Meta events through the official API. Use individual chats and reply with a generic status or authenticated review link. | Verify enrollment, revocation, duplicate delivery, failed webhook verification and expired authenticated links in a Meta test environment. Review real message templates for student-data leakage. |
| Sensitive records persist outside the school-approved system | Keep raw registers and student names out of work trackers, traces, provider logs and diagnostic exports. Document which service receives what, its retention, and how the school exercises deletion. Restrict support access and audit record changes. | School sponsor approves the fields, vendor handling, retention and contact process. Engineering demonstrates timed cleanup and a backup restore before enabling real records. |
| Busy attendance window exhausts capacity | Run OCR asynchronously with bounded queues, per-school quotas, backoff and monitoring. Keep manual review usable during an OCR outage. Test peak submissions against agreed school sizes, including simultaneous first-period traffic and retry behavior. | Record peak throughput, queue delay, error rate and recovery time. Set thresholds from pilot size and verify the manual fallback. |

## Review and approval procedure

1. Engineering keeps the local walkthrough synthetic and records which features call external providers.
2. Before a pilot, independent QA exercises the school/teacher permission matrix, keyboard and narrow-screen behavior with fictional data and records remaining defects by severity.
3. Product & Design validates accuracy with school staff using approved synthetic registers and agrees on the supported register format and unreadable-photo flow.
4. Engineering, QA, Product & Design and the school sponsor review the pilot evidence. The passed local walkthrough may be shown with fictional records; real records and WhatsApp remain disabled while any pilot control is missing.

## Reference documentation

- [Meta webhook verification](https://developers.secure.facebook.com/docs/graph-api/webhooks/getting-started)
- [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)


