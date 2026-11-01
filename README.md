# TNM Stock Dashboard

React + TypeScript + Vite dashboard deployed as a Vercel SPA. Browser code
talks only to `/api/*`; the Vercel functions own Google Sheets access and
server-only configuration. The current release is read-only and clearly
separates synthetic demo data from live inventory.

## Local development

```text
npm install
npm run dev
```

Copy `.env.example` to `.env.local`. `TNM_API_TOKEN` is exchanged by
`/api/session` for an HTTP-only cookie; it is never prefixed with `VITE_` or
included in the client bundle. Set `TNM_DEMO_MODE=true` for local synthetic
data. Live mode requires the service-account JSON, registry tabs, and read
access to each source spreadsheet.

## Checks

```text
npm run build
npm test
```

## Vercel deployment

Import this repository into Vercel. The included [vercel.json](./vercel.json)
builds `dist` and routes `/api/*` to Vercel's detected Node.js functions while
sending other paths to the SPA. Configure every variable in `.env.example` as a Vercel
server environment variable. Never add service-account credentials or
`TNM_API_TOKEN` as `VITE_*` variables.

Each source spreadsheet must contain a `registry` tab with `ITEM NAME` in
column A and `TAB NAME` in column B. The dashboard reads every tab listed in
the registry, so adding or removing an item tab only requires updating that
registry. Set `TNM_REGISTRY_TAB` if the registry uses a different tab name.

`GET /api/health` reports only boolean configuration status and never returns
credentials. `GET /api/inventory` requires the HTTP-only session cookie. Google
Sheets access uses read-only OAuth scope and reports partial source failures
instead of claiming a complete snapshot.

Operational requirements, transfers, supplier sourcing, order tracking,
spreadsheet writes, and audit persistence remain disabled until a transactional
database, idempotency strategy, approved control-sheet schema, and
reconciliation process are configured. Loose-ball shortages are never eligible
for sourcing. Supplier availability is not treated as owned stock, and orders
are not treated as received inventory.
