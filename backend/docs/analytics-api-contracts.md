# Proposed analytics API contracts

These are the proposed contracts for the frontend analytics pages. They use
the existing in-memory dataset cache and sales workspace. Monetary and
percentage values are decimal strings, matching the existing sales API;
counts are JSON integers.

## Shared date filtering

All sales analytics endpoints accept:

| Query | Type | Meaning |
| --- | --- | --- |
| `start_date` | `YYYY-MM-DD`, optional | Inclusive lower bound on the bill date |
| `end_date` | `YYYY-MM-DD`, optional | Inclusive upper bound on the bill date |

Dates in Sheets are parsed as `d/m/YYYY`. Either bound can be omitted. An
invalid date or a start date later than the end date returns HTTP 422. Each
response echoes `date_range: { start_date: string | null, end_date: string | null }`.

Collected revenue uses `Bills.Final Total`. Product revenue and recorded
profit use `BillItems.Total` and `BillItems.Profit`; courier and GPay charges
are not added to product revenue. Product-level/category-level sales only
include item rows linked to a unique bill. Orphan rows and rows linked to
duplicate bill numbers are excluded from matched-bill analytics and counted
in data-quality fields. Historical amounts are never recalculated from the
current Profit sheet.

`duplicate_bill_numbers`, `orphan_bill_item_rows`, and
`reconciliation_warning_count` in `data_quality` are source-wide audit counts,
so existing reconciliation warnings remain visible even for a narrower date
range. Unparseable-date, unmatched-catalog, and invalid-numeric counts apply
to the endpoint's selected population.

## `GET /api/analytics/product-affinity`

Returns article-wise basket combinations and cross-sell recommendations.
Article identity is the normalized registered item name; shades and quantities
do not create separate identities or additional bill counts. Each bill number
must be unique to be included. Duplicate bill numbers are excluded, and the
existing candidate and per-bill combination limits remain in effect.

Query parameters:

| Query | Type | Meaning |
| --- | --- | --- |
| `start_date` | `YYYY-MM-DD`, optional | Inclusive lower bill-date bound |
| `end_date` | `YYYY-MM-DD`, optional | Inclusive upper bill-date bound |
| `combination_type` | string | `popular_pairs` (default), `groups_of_3`, or `all` (sizes 2–5) |
| `search` | string, optional | Case-insensitive substring match against article names in returned results |
| `min_bills` | integer | Minimum distinct bills containing a combination; defaults to 3, minimum 2, maximum 1000 |

Unknown combination types and invalid date ranges return HTTP 422. Shade
details list the variants recorded for each article in the selected date
range; they do not affect article identity or ranking. Combinations and
recommendations are ranked by distinct bill count, then article names. Each
qualifying pair produces one recommendation, anchored on the first article in
normalized alphabetical order, so reciprocal rows cannot inflate counts.

`co_occurrence` contains the top 30 articles by bill frequency among the
filtered qualifying pairs. Its square matrix is symmetric: off-diagonal cells
count bills containing both articles, diagonal cells count bills containing
the article, and `excluded_item_count` reports articles omitted by the cap.

```json
{
  "status": "completed",
  "date_range": { "start_date": null, "end_date": null },
  "combination_type": "popular_pairs",
  "summary": {
    "bill_count": 0,
    "combination_count": 0,
    "recommendation_count": 0,
    "excluded_duplicate_bill_numbers": 0,
    "minimum_bills": 3,
    "skipped_large_bills": 0,
    "truncated": false
  },
  "combinations": [{
    "items": ["Article A", "Article B"],
    "item_details": [
      { "item": "Article A", "shades": ["Blue"] },
      { "item": "Article B", "shades": ["Red"] }
    ],
    "count": 3
  }],
  "recommendations": [{
    "product": "Article A",
    "suggested_product": "Article B",
    "count": 3
  }],
  "co_occurrence": {
    "items": ["Article A", "Article B"],
    "matrix": [[3, 3], [3, 3]],
    "truncated": false,
    "excluded_item_count": 0
  }
}
```

## `GET /api/analytics/trends`

Accepts the shared date bounds and `grain` (`daily`, `weekly`, or `monthly`;
default `daily`). Returns period series, period-over-period changes, payment
mix, weekday/hour activity, festive peaks, and data-quality counts.

`yoy_series` compares each period with the matching prior-year period. When
the requested range starts or ends within a period, only that selected slice
is compared; for example, a month-to-date request never uses the full
prior-year month as its baseline. Weekly comparisons shift by 364 days to
preserve weekdays.

`seasonality` is present only when the selected range spans more than 365
days. It reports average collected revenue and bill count for each calendar
month across the years present in that range.

## `GET /api/analytics/overview`

Returns the selected period's headline metrics, daily trend, category
breakdown, top products and data-quality counts.

```json
{
  "status": "completed",
  "date_range": { "start_date": "2026-01-01", "end_date": "2026-01-31" },
  "metrics": {
    "collected_revenue": "0.00",
    "matched_product_revenue": "0.00",
    "recorded_item_profit": "0.00",
    "bill_count": 0,
    "average_collected_bill_value": null
  },
  "daily_trend": [{
    "date": "2026-01-01",
    "bill_count": 0,
    "collected_revenue": "0.00",
    "matched_product_revenue": "0.00",
    "recorded_item_profit": "0.00"
  }],
  "category_breakdown": [{
    "category": "Unassigned",
    "matched_product_revenue": "0.00",
    "recorded_item_profit": "0.00",
    "quantity_sold": "0",
    "bill_count": 0
  }],
  "top_products": [{
    "category": "Unassigned",
    "sub_category": "Example",
    "item": "Example",
    "shade": "001",
    "matched_product_revenue": "0.00",
    "recorded_item_profit": "0.00",
    "recorded_margin_percent": null,
    "quantity_sold": "0",
    "bill_count": 0
  }],
  "data_quality": {
    "duplicate_bill_numbers": 0,
    "orphan_bill_item_rows": 0,
    "reconciliation_warning_count": 0,
    "unmatched_catalog_item_rows": 0,
    "unparseable_bill_date_rows": 0,
    "unparseable_matched_item_date_rows": 0,
    "invalid_product_total_rows": 0,
    "invalid_recorded_profit_rows": 0,
    "invalid_quantity_rows": 0
  }
}
```

## `GET /api/analytics/colour-of-the-week`

Accepts the shared date bounds. Returns performance for `BillItems` rows whose
`Reason of Change` is `Colour of the Week`. Matching ignores case and repeated
whitespace. Only rows linked to a unique bill are included; orphan rows and
rows linked to duplicate bill numbers remain excluded.

The response groups tagged lines by category, item, and shade. Summary counts
are integers; revenue, profit, quantity, and percentage values are decimal
strings. `revenue_share_percent` compares tagged product revenue with all
matched product revenue in the same selected range.

```json
{
  "status": "completed",
  "reason": "Colour of the Week",
  "date_range": { "start_date": null, "end_date": null },
  "summary": {
    "line_count": 0,
    "bill_count": 0,
    "variant_count": 0,
    "units_sold": "0",
    "matched_product_revenue": "0",
    "recorded_item_profit": "0",
    "recorded_margin_percent": null,
    "revenue_share_percent": null,
    "average_revenue_per_bill": null
  },
  "colours": [{
    "category": "Unassigned",
    "sub_category": null,
    "item": "Example",
    "shade": "001",
    "matched_product_revenue": "0",
    "recorded_item_profit": "0",
    "recorded_margin_percent": null,
    "quantity_sold": "0",
    "bill_count": 0,
    "line_count": 0
  }],
  "data_quality": {
    "unmatched_catalog_item_rows": 0,
    "invalid_product_total_rows": 0,
    "invalid_recorded_profit_rows": 0,
    "invalid_quantity_rows": 0
  }
}
```

## `GET /api/analytics/categories`

Accepts the shared date bounds. Returns catalogue counts alongside matched
sales metrics for each category, plus source-wide and selected-range quality
counts.

```json
{
  "status": "completed",
  "date_range": { "start_date": null, "end_date": null },
  "summary": {
    "category_count": 0,
    "product_count": 0,
    "variant_count": 0
  },
  "categories": [{
    "category": "Example",
    "sub_category_count": 0,
    "product_count": 0,
    "variant_count": 0,
    "matched_product_revenue": "0.00",
    "recorded_item_profit": "0.00",
    "quantity_sold": "0",
    "bill_count": 0
  }],
  "data_quality": {
    "unmatched_catalog_item_rows": 0,
    "orphan_bill_item_rows": 0,
    "duplicate_bill_numbers": 0,
    "reconciliation_warning_count": 0,
    "unparseable_bill_date_rows": 0,
    "unparseable_matched_item_date_rows": 0,
    "invalid_product_total_rows": 0,
    "invalid_recorded_profit_rows": 0,
    "invalid_quantity_rows": 0
  }
}
```

## `GET /api/analytics/inventory/metrics`

Accepts the shared date bounds. Returns category stock and valuation, sales
velocity, days of stock, sell-through, stock-out risk, and a turnover KPI from
the loaded catalogue and precomputed sales groups.

- Days of stock is current known stock divided by selected-period units per
  day. Sell-through is units sold divided by units sold plus current stock.
- Turnover is units sold divided by current known stock. It is a current-stock
  proxy because historical average inventory is not present in the sheets.
- Unknown stock makes category coverage and turnover `null`; known partial
  stock and value sums remain visible with `unknown_stock_records`.
- Risk levels are `stocked_out`, `high` (under 7 days), `medium` (7–13),
  `low` (14–29), and `healthy` (30+). Products without assessable stock or
  sales velocity are counted in `unassessable_records` and omitted from
  `risk_rows`.

## `GET /api/analytics/products`

Accepts the shared date bounds and optional `category`, `item`, `limit`
(default 100, maximum 500), and `offset` (default 0). Results are product
shade/variant rows suitable for category → item → shade drill-down. The
backend supplies all catalogue and sales metrics; the client only filters,
formats, and displays them.

```json
{
  "status": "completed",
  "date_range": { "start_date": null, "end_date": null },
  "total": 0,
  "limit": 100,
  "offset": 0,
  "available_categories": [],
  "available_items": [],
  "products": [{
    "category": "Example",
    "sub_category": "Example",
    "item": "Example",
    "shade": "001",
    "barcode": null,
    "hook_stock": null,
    "cash_price": null,
    "gpay_price": null,
    "matched_product_revenue": "0.00",
    "recorded_item_profit": "0.00",
    "recorded_margin_percent": null,
    "quantity_sold": "0",
    "bill_count": 0
  }],
  "data_quality": {
    "unmatched_catalog_item_rows": 0,
    "orphan_bill_item_rows": 0,
    "duplicate_bill_numbers": 0,
    "reconciliation_warning_count": 0,
    "unparseable_bill_date_rows": 0,
    "unparseable_matched_item_date_rows": 0,
    "invalid_product_total_rows": 0,
    "invalid_recorded_profit_rows": 0,
    "invalid_quantity_rows": 0
  }
}
```

## `GET /api/analytics/profitability`

Accepts the shared date bounds and optional `category`, `item`, `limit`, and
`offset`. Revenue and profit are recorded transaction values. Margin is
derived only from those recorded values; the current Profit sheet is not used
to reprice historical transactions.

```json
{
  "status": "completed",
  "date_range": { "start_date": null, "end_date": null },
  "summary": {
    "matched_product_revenue": "0.00",
    "recorded_item_profit": "0.00",
    "recorded_margin_percent": null,
    "line_count": 0,
    "profitable_line_count": 0,
    "loss_line_count": 0
  },
  "total": 0,
  "limit": 100,
  "offset": 0,
  "products": [{
    "category": "Example",
    "sub_category": "Example",
    "item": "Example",
    "shade": "001",
    "matched_product_revenue": "0.00",
    "recorded_item_profit": "0.00",
    "recorded_margin_percent": null,
    "quantity_sold": "0",
    "bill_count": 0
  }],
  "data_quality": {
    "orphan_bill_item_rows": 0,
    "duplicate_bill_numbers": 0,
    "reconciliation_warning_count": 0,
    "unmatched_catalog_item_rows": 0,
    "unparseable_bill_date_rows": 0,
    "unparseable_matched_item_date_rows": 0,
    "invalid_product_total_rows": 0,
    "invalid_recorded_profit_rows": 0,
    "invalid_quantity_rows": 0
  }
}
```

The response also includes four additive sections; existing summary, product,
pagination, and data-quality keys are unchanged.

### `waterfall`

Bill-level P&L bridge using `Bills.Final Total`, `Bills.Total Profit`, courier
charges, and GPay charges:

- `product_revenue` = Final Total − courier − GPay.
- `implied_cogs` = product revenue − recorded Total Profit.
- `gross_profit` = recorded Total Profit.
- `profit_after_charges` = gross profit − courier − GPay.
- `product_revenue_variance` compares bill-derived product revenue with summed
  matched item revenue; `gross_profit_variance` compares waterfall gross profit
  with the summed recorded item profit for the selected products.
- `net_profit` remains `null` because full overheads are not recorded.

Duplicate or missing bill numbers and bills with invalid required values are
excluded and counted. With product filters, the waterfall includes whole bills
that contain a selected product; product-table totals remain line-item based.

### `margin_trend`

Returns `grain` (`daily`, `weekly`, or `monthly`) and period rows containing
product revenue, gross profit, margin percentage, and profit after charges. The
grain is daily through 62 days, weekly through 366 days, and monthly beyond that.

### `discount_leakage`

Compares recorded `BillItems.Total` with quantity × the current Profit sheet
cash or GPay selling price selected by `Bills.Payment Mode`. This is a current
reference comparison, not historical repricing. Positive variance is discount
leakage; negative variance is reported separately as premium revenue. Missing
or ambiguous references, unsupported payment modes, and invalid numeric values
are excluded with exact reason counts.

### `margin_pareto`

Products ranked by recorded item profit, with revenue, margin, and cumulative
share of total recorded product profit. Cumulative share is `null` when total
profit is zero.

## `GET /api/analytics/restocking`

Uses the current catalogue snapshot, not a sales date range. Accepts optional
`category`, `search`, `limit` (default 100, maximum 500), and `offset`
(default 0). To avoid inventing reorder thresholds or quantities, an item is
listed only when its existing Hooks `Alerts` value is non-empty. No suggested
order quantity is returned.

```json
{
  "status": "completed",
  "total": 0,
  "limit": 100,
  "offset": 0,
  "items": [{
    "category": "Example",
    "sub_category": "Example",
    "item": "Example",
    "shade": "001",
    "alerts": "Existing Hooks alert",
    "hook_stock": null,
    "upind": null,
    "uppack": null,
    "hook_bhiwandi": null,
    "supplier": null
  }],
  "data_quality_warnings": []
}
```

An item with no unique supplier mapping has `supplier: null`; duplicate
supplier mappings and catalogue warnings remain visible in
`data_quality_warnings`.
