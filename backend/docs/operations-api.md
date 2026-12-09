# Operations API contracts

Phase 8 adds server-owned targets, alert rules, full CSV exports, and the
once-daily summary used by Vercel Cron. It reuses the existing dataset cache
and Overview analytics, so recorded sales values and API keys do not change.

## Settings and storage

`GET /api/operations/settings` returns:

```json
{
  "status": "completed",
  "settings": {
    "revenue_target": 1000000,
    "profit_target": 300000,
    "margin_target_percent": 40,
    "stock_cover_days": 14,
    "alert_window_days": 30,
    "daily_summary_recipients": []
  },
  "storage": {
    "editable": true,
    "source": "file",
    "path": "/app/backend/app/data/settings.json"
  }
}
```

`PUT /api/operations/settings` accepts the same `settings` object. Unknown
fields, invalid email addresses, non-finite numbers, and out-of-range values
return 422. Targets must be non-negative; margin is -100 to 100; both day
windows are 1 to 365; at most 10 unique recipients are allowed.

The bundled `backend/app/data/settings.json` is the persistent store for
self-hosted deployments. Writes use a temporary file plus atomic replacement.
Set `TNM_SETTINGS_FILE` to choose another writable path.

Vercel function storage is not durable. There, `TNM_SETTINGS_JSON` (a full or
partial JSON object merged over the bundled defaults) is the persistent store.
The API reports `editable: false` and returns 409 for writes, rather than
silently saving to ephemeral storage. Change the environment variable and
redeploy. `VERCEL=1` without that variable uses read-only bundled defaults.

## Targets and alerts

`GET /api/operations/status` accepts the shared inclusive `start_date` and
`end_date` bounds. It returns:

- `metrics`: exactly the Overview headline metrics for the same range.
- `settings` and `settings_storage`: the active server configuration.
- `targets`: collected revenue, recorded item profit, and recorded gross
  margin progress. `progress_percent` is `actual / target * 100`; zero targets
  return `null` progress and `no_target`. Gross margin uses recorded item
  profit divided by matched product revenue.
- `alerts`: the rule thresholds, counts, exclusions, and matching alert rows.

Alert rules:

| Type | Condition | Severity |
| --- | --- | --- |
| `margin` | Product/shade recorded margin is strictly below `margin_target_percent` | `high` when negative, otherwise `medium` |
| `stock_out` | Known stock cover is at or below `stock_cover_days` | `high` when stock is zero, otherwise `medium` |

Stock cover is current known stock divided by units sold per day in the
selected range. Products without matched revenue are excluded from margin
rules. Unknown stock, no sales velocity, and an empty range are excluded from
stock rules. Exact exclusion counts are returned; excluded records are never
presented as healthy.

The Overview page uses this endpoint for its target cards and alerts panel.
The selected dashboard date range controls both. The daily email instead uses
`alert_window_days` ending on the latest valid loaded sale date, avoiding an
empty report when the workbook itself is historical.

## CSV exports

`GET /api/exports/{resource}.csv` streams UTF-8 CSV with a BOM, an attachment
filename, and `Cache-Control: no-store`. Formula-like text cells are prefixed
with an apostrophe to prevent spreadsheet execution. Exports ignore pagination
and return the full filtered population.

| Resource | Rows | Supported filters |
| --- | --- | --- |
| `transactions` | Matched bill transactions | `search`, `payment_mode` |
| `sales-issues` | Sales audit findings | None |
| `products` | Catalogue product sales analytics | Dates, `category`, `item` |
| `profitability` | Matched product profitability | Dates, `category`, `item` |
| `restocking` | Existing Hooks alert candidates | `category`, `search` |
| `customers` | Customer profile records | `search` |
| `suppliers` | Supplier directory | None |
| `supplier-mappings` | Article/supplier mappings | None |
| `supplier-issues` | Supplier audit findings | None |
| `overview-daily` | Overview daily trend | Dates |
| `overview-categories` | Overview category breakdown | Dates |
| `overview-products` | Overview top products | Dates |
| `categories` | Category performance | Dates |
| `inventory-risk` | Assessable stock-risk rows | Dates |
| `inventory-categories` | Inventory category valuation/coverage | Dates |
| `inventory-ageing` | Current stock-ageing rows | None |
| `product-rollup` | Product/shade rollup | Dates, `level=item\|shade` |

Unknown resources or invalid filters return 422. The frontend's shared table
control exports loaded rows for client-side tables and calls these endpoints
for server-paginated tables, so an export is not limited to the visible page.
The two hand-built cohort/co-occurrence matrices also have export controls.

## Daily summary and Vercel Cron

`GET /api/cron/daily-summary` is scheduled in `vercel.json` at `0 1 * * *`
(01:00 UTC, approximately 06:30 IST). This is one run per day, which satisfies
the Hobby plan limit. Hobby may invoke it at any point within that hour.

Authentication:

- Set `CRON_SECRET` to a random value of at least 16 characters in Production.
- Vercel sends `Authorization: Bearer <CRON_SECRET>`.
- The route rejects missing/incorrect secrets. On Vercel, a missing secret
  fails closed with 503. Local manual runs may omit the secret.
- The cron path is handled before the normal HTTP Basic middleware, so the
  scheduler does not receive a browser login redirect.

The summary uses the same `get_overview_analytics` metrics as the dashboard,
then adds target progress and alerts for its explicit date range. It sends a
plain-text and HTML email via SMTP. Configure `TNM_SMTP_HOST`, port, security,
optional username/password, `TNM_SMTP_FROM`, and at least one recipient in
settings. Missing delivery configuration or SMTP failure returns 502 so the
failure is visible in Vercel logs; it never reports an unsent email as sent.

Preview without sending:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  'https://your-project.vercel.app/api/cron/daily-summary?dry_run=true'
```

`delivery.status` is `sent` or `preview`. The response includes `date_range`,
`metrics`, `targets`, `alerts`, and `generated_at` for reconciliation.

Cron jobs run only on production, do not follow redirects, and Vercel does not
retry failed invocations. Delivery is best effort and can occasionally be
duplicated; monitor the Cron Jobs logs and SMTP provider. The endpoint is safe
to invoke manually, but Vercel's once-daily schedule is the only automatic
trigger configured by this repository.
