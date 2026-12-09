# Customer API

Customer endpoints read the existing shared in-memory dataset. They do not
make separate Google Sheets requests and do not add customer names or phone
numbers to generic sales audit responses.

## `GET /api/customers`

Query parameters:

- `search`: optional case-insensitive substring match against customer ID,
  name, Phone1, or Phone2.
- `limit`: 1–500; defaults to 100.
- `offset`: zero or greater; defaults to 0.

Search and pagination are applied server-side to the cached customer records.
`total` reports the number of matching records before pagination, and `summary`
is calculated over the full directory, independent of the current search or
page:

| Summary field | Meaning |
| --- | --- |
| `customer_count` | All customer worksheet records, including rows without IDs and duplicate IDs |
| `unique_customer_count` | Distinct, non-blank Customer IDs appearing on exactly one customer record |
| `duplicate_customer_ids` | Duplicate excess records (additional rows for IDs appearing more than once) |
| `rows_missing_customer_id` | Customer records with a blank Customer ID |

Returns paginated customer records containing `sheet_row`, `customer_id`,
`customer_name`, `phone1`, `phone2`, `first_visit`, `last_visit`,
`expenditure`, `total_bills`, and `points`, plus `duplicate_customer_id` and
`transaction_count`. Values from the sheet are preserved as display strings.
Blank-ID and duplicate-ID rows remain in the directory. A duplicate ID is
ambiguous: its records receive no linked transaction count or purchase history.
Transactions are associated only through `Bills.Customer ID`.

## `GET /api/customers/{customer_id}`

Returns one customer profile and the customer's chronological transaction
history, including recorded line-item totals and profit. Customer association
uses `Bills.Customer ID`. Duplicate customer IDs return HTTP 409 rather than
choosing a profile or assigning history ambiguously; unknown IDs return 404.

## Customer analytics

The analytics routes below use the same authenticated customer-data permission
model as the directory. They read the shared snapshot and never make separate
Sheets requests. Blank and duplicated Customer IDs are excluded from metrics.
Bills with missing or ambiguous bill numbers, invalid dates, duplicate bill
numbers, or unmatched/duplicate customer IDs are excluded and counted in
`data_quality`. Invalid bill totals remain usable for frequency but exclude the
affected customer from monetary distributions.

All routes accept optional ISO `start_date` and `end_date` query parameters.
An inverted range returns HTTP 422. When omitted, bounds use the earliest and
latest known customer or bill date.

### `GET /api/customers/analytics/segments`

Returns selected-range customer activity and behaviour:

- `summary`: active, new, returning, unclassified, repeat customers, repeat
  rate, average bill frequency, and average customer value.
- `activity`: daily, weekly, or monthly active/new/returning counts. The grain
  is daily through 62 days, weekly through 366 days, and monthly beyond that.
- `frequency_histogram` and `clv_histogram`: customer counts by purchase
  frequency and recorded collected value to date.
- `rfm_segments` and `rfm_points`: RFM segment counts and customer-level points.
  Recency and frequency use the selected range; monetary uses valid selected
  bill totals and quintile scoring. Segment rules combine all three scores:
  Champions (R/F/M ≥ 4), Loyal (F ≥ 4 and M ≥ 3), Potential loyal (R ≥ 3, F ≥ 2,
  M ≥ 3), New (one bill and R ≥ 3), At risk (R ≤ 2 and F ≥ 3), and Lapsed for
  the remainder. Customer value is a historical recorded-revenue proxy, not a
  forecast.

New/returning classification uses the profile `First Visit`, falling back to
the earliest known bill when that date is unavailable. Customers with no usable
first-visit date are reported as unclassified.

### `GET /api/customers/analytics/cohorts`

Groups unique customers by profile `First Visit` month through the selected end
date. `cohorts` contains `cohort_month`, `cohort_size`, and monthly `retention`
cells from month 0 through month 12. A customer is retained in a month when at
least one valid bill exists in that calendar month.

`cohort_customer_count` is the sum of cohort sizes. It plus
`excluded_customer_count` equals `total_customer_count`; exclusion reasons are
reported separately for missing, invalid, and future first-visit dates.

### `GET /api/customers/analytics/lapsed`

Optional `days` (1–3650, default 90) sets the lapse threshold. The list is based
on profile `Last Visit`, not inferred from bill history, and is sorted by days
since last visit. Each row includes customer ID, name, Phone1, last visit, days
since visit, distinct bill count, and complete lifetime value when available.

Because this response contains names and phone numbers for follow-up, it uses
the same dedicated-page authentication as `GET /api/customers`. The frontend
CSV export quotes cells and neutralises spreadsheet formula prefixes.

### `GET /api/customers/analytics/concentration`

Returns all-history customer revenue concentration through the selected end
date. `points` is a Lorenz curve from 0% to 100% cumulative customer and revenue
share. The response also includes total revenue, top-10%/top-20% revenue shares,
a Gini coefficient, and exact included/excluded customer counts. Customers with
any invalid lifetime bill total are excluded rather than undervalued.
