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
