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
  requests except `/api/health`.
- Share the Google sheets with the service account as Viewer only.
- Never commit `.env*` (except the `.env.example` templates) or `backend/credentials/`.

## Operations

- **Targets and alerts:** Overview shows server-owned revenue, recorded-profit,
  and margin targets plus low-margin and stock-cover alerts for the selected
  period. Edit targets on self-hosted deployments; the validated settings live
  in `backend/app/data/settings.json`.
- **CSV exports:** every table has an export control. Server-paginated tables
  use `/api/exports/{resource}.csv` to export all filtered rows, not just the
  visible page. Client-side tables export all loaded rows.

On Vercel, function storage is read-only. Set `TNM_SETTINGS_JSON` to a full or
partial settings object and redeploy; the UI will show that settings are
environment-managed.

See [Operations API contracts](backend/docs/operations-api.md) for schemas,
export resources, and alert exclusions.

## Deployment

`vercel.json` serves the frontend and routes `/api/*` to the backend. Data is
cached in memory per server instance (see `TNM_DATA_CACHE_TTL_SECONDS`).
