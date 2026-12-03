# Maple Grove · AI-assisted attendance

Local teacher portal for reviewing paper-register attendance before saving it. It uses a fictional school, class and roster. See [Production plan](PRODUCTION-PLAN.md) for migration, WhatsApp rollout and capacity planning and [Security review](SECURITY.md) for approval gates.

## Production stack decision

The selected target is Next.js App Router on Node.js LTS, FastAPI on Python 3.12, and managed PostgreSQL 18. The current folder is still the earlier vanilla-JavaScript/Python/SQLite demo; the migration has not been implemented. Do not use real student data until authentication, school-scoped authorization, private image handling, operations, school approval and the release gates are complete.

## Start on Windows

Run `./Start-Local.ps1` from PowerShell in this project folder and keep the terminal open. Then open http://127.0.0.1:8787/. You can also run `python -B backend/server.py` directly. The server listens on loopback only. Use Python 3 with SQLite support. The frontend source lives in `frontend/` and the API in `backend/`.

## Try the demo

1. Choose a JPG or PNG, such as [Sample-Register.png](Sample-Register.png), and select **Analyze photo**. The local server detects Tesseract on PATH. The supported printed format shows the class, date, exact roster names, and explicit P, A, or L marks.
2. For direct entry or corrections, choose **Enter manually** or **Edit saved attendance**. For a demo without image analysis, choose **Use sample register**.
3. Review the proposed attendance and correct any marks. Unclear OCR results stay blank. Confirm to save the register, then check **Saved attendance**.

## AI image analysis

Start with `./Start-AI.ps1` in PowerShell to run cloud AI mode. The script asks for an API key using hidden input and keeps it only in the server process while it runs. Never paste an API key into chat or commit it into this project. The AI returns suggested marks for the fixed demo roster. Every status must still be reviewed before saving.

When using a provider account or API key, ask a parent or guardian to help set it up. Before selecting Analyze photo, check the disclosure. It sends the uploaded photo to OpenAI. Use only synthetic registers unless your school has approved its handling of real student records.

Local OCR mode remains available with `./Start-Local.ps1`. It keeps the photo on this computer and works best with printed registers. Manual entry works in either mode.

## Optional vision extraction

The script sets `ATTENDANCE_ALLOW_VISION=1` for the server. Test with [Sample-Register.png](Sample-Register.png) and compare every proposed mark against that fictional source.

## Project state

The local demo prioritizes the upload, review and confirmation interaction for one roster. WhatsApp Cloud API staging setup and an authenticated, multi-school deployment are separate production milestones described in the plan.


