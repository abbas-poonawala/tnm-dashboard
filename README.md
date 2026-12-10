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
- Share the Google sheets with the service account as Viewer by default.
  Only opt into Restock Log writes as described below.
- Never commit `.env*` (except the `.env.example` templates) or `backend/credentials/`.

## Operations

- **Targets and alerts:** Overview shows server-owned revenue, recorded-profit,
  and margin targets plus low-margin and stock-cover alerts for the selected
  period. Edit targets on self-hosted deployments; the validated settings live
  in `backend/app/data/settings.json`.
- **Colour of the Week:** the Analytics page summarizes uniquely matched
  `BillItems` rows whose `Reason of Change` is `Colour of the Week`, grouped by
  item and shade for the selected date range.
- **CSV exports:** every table has an export control. Server-paginated tables
  use `/api/exports/{resource}.csv` to export all filtered rows, not just the
  visible page. Client-side tables export all loaded rows.

On Vercel, function storage is read-only. Set `TNM_SETTINGS_JSON` to a full or
partial settings object and redeploy; the UI will show that settings are
environment-managed.

### Restock Log writes (optional)

Restocking > **Smart restock list** can append selected recommendations to the
`Restock Log` sheet in the Hooks workbook. The separate **Restock log** tab reads
that sheet, marks duplicate rows, and offers CSV export. Saving does not change
stock quantities or mark items as received.

Writing is disabled by default:

1. Set `TNM_ENABLE_RESTOCK_LOG_WRITE=true` in the backend environment.
2. Delete any cached Google OAuth token so the backend can request the full
   `https://www.googleapis.com/auth/spreadsheets` scope instead of the read-only
   scope. The token cache path is configurable with `GOOGLE_TOKEN_FILE`.
3. Share the `TNM_HOOKS` workbook with the service account email as **Editor**.
   Keep other workbooks as Viewer.
4. Redeploy the backend.

If the sheet is missing, the backend creates it with these headers:
`Item`, `Shade / Variant`, `Barcode ID`, `Restock from`, `Date`, `Time`, `Notes`,
`Current Quantity [Overall]`, `Restocked?`.

Duplicates use item + shade (case, spaces, and punctuation are ignored), falling
back to item + barcode when shade is blank. Existing pending and restocked rows
both count. If any selected item is a duplicate, **nothing in that request is
written**; the dashboard lists the conflicting sheet rows so you can remove the
duplicate selection. This check is serialized within one backend instance, but
multiple backend instances or manual sheet edits can still race, so review the
log after saving. Row time uses UTC.

See [Operations API contracts](backend/docs/operations-api.md) for schemas,
export resources, and alert exclusions.

## Deployment

`vercel.json` serves the frontend and routes `/api/*` to the backend. Data is
cached in memory per server instance (see `TNM_DATA_CACHE_TTL_SECONDS`).
