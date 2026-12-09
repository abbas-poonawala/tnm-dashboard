# TNM Dashboard

Business dashboard for Threads & More. FastAPI backend reads the Hooks,
Supplier (and, for Dewdrop shade numbers only, Godown) Google Sheets; a
React + Vite frontend displays the results.

## Setup

Backend (Python 3.13+):

    cd backend
    pip install -r requirements-dev.txt
    cp .env.example ../.env.local      # then fill it in
    uvicorn main:app --reload          # http://127.0.0.1:8000
    python -m pytest                   # run the tests from the backend folder

Frontend:

    cd frontend
    cp .env.example .env.local
    npm ci
    npm run dev                        # http://localhost:5173

## Security

- Set `TNM_BASIC_AUTH_USER` / `TNM_BASIC_AUTH_PASSWORD` for any deployment.
  Without them the API is open (local dev only); on Vercel it refuses all
  requests except `/api/health` and the separately authenticated cron route.
- Set a random `CRON_SECRET` (16+ characters) in Vercel Production for the
  daily summary. Never expose it in frontend environment variables.
- Share the Google sheets with the service account as Viewer only.
- Never commit `.env*` (except the `.env.example` templates) or `backend/credentials/`.

## Operations

- **Targets and alerts:** Overview shows server-owned revenue, recorded-profit,
  and margin targets plus low-margin and stock-cover alerts for the selected
  period. Edit targets and daily-summary recipients on self-hosted deployments;
  the validated settings live in `backend/app/data/settings.json`.
- **CSV exports:** every table has an export control. Server-paginated tables
  use `/api/exports/{resource}.csv` to export all filtered rows, not just the
  visible page. Client-side tables export all loaded rows.
- **Daily email:** Vercel Cron calls `/api/cron/daily-summary` once daily at
  01:00 UTC (about 06:30 IST; Hobby may run within that hour). Figures come
  from the same Overview calculation for an explicit lookback ending on the
  latest loaded sale date.

On Vercel, function storage is read-only. Set `TNM_SETTINGS_JSON` to a full or
partial settings object and redeploy; the UI will show that settings are
environment-managed. Configure `TNM_SMTP_HOST`, `TNM_SMTP_PORT`,
`TNM_SMTP_SECURITY`, optional `TNM_SMTP_USERNAME` / `TNM_SMTP_PASSWORD`,
`TNM_SMTP_FROM`, and at least one `daily_summary_recipients` setting. Missing
SMTP configuration makes the cron fail visibly rather than claiming an email
was sent.

Manual preview (use the same secret as Vercel):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  'https://your-project.vercel.app/api/cron/daily-summary?dry_run=true'
```

See [Operations API contracts](backend/docs/operations-api.md) for schemas,
export resources, alert exclusions, and cron behavior.

## Deployment

`vercel.json` serves the frontend, routes `/api/*` to the backend, and registers
the once-daily cron. Data is cached in memory per server instance (see
`TNM_DATA_CACHE_TTL_SECONDS`). Vercel cron runs only on production, does not
retry failures, and delivery is best effort; monitor the Cron Jobs logs.
