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

Returns paginated customer records containing `sheet_row`, `customer_id`,
`customer_name`, `phone1`, `phone2`, `first_visit`, `last_visit`,
`expenditure`, `total_bills`, and `points`, plus `duplicate_customer_id` and
`transaction_count`. Values from the sheet are preserved as display strings.

## `GET /api/customers/{customer_id}`

Returns one customer profile and the customer's chronological transaction
history, including recorded line-item totals and profit. Customer association
uses `Bills.Customer ID`. Duplicate customer IDs return HTTP 409 rather than
choosing a profile or assigning history ambiguously; unknown IDs return 404.
