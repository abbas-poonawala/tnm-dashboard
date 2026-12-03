import type { FormEvent } from "react";
import { useCallback, useState } from "react";
import { X } from "lucide-react";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import { Button } from "../components/ui/button";
import { useApiResource } from "../hooks/useApiResource";
import { formatCount, formatCurrency } from "../lib/format";
import {
  getCustomer,
  getCustomers,
  type Customer,
  type Transaction,
  type TransactionItem,
} from "../services/api";

const PAGE_SIZE = 100;

export default function Customers() {
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null
  );

  const fetchCustomers = useCallback(
    () => getCustomers(search || undefined, PAGE_SIZE, offset),
    [search, offset]
  );
  const customersResource = useApiResource(
    `customers:${search}:${offset}`,
    fetchCustomers
  );
  const fetchDetail = useCallback(
    () => getCustomer(selectedCustomerId ?? ""),
    [selectedCustomerId]
  );
  const detailResource = useApiResource(
    `customer:${selectedCustomerId ?? "none"}`,
    fetchDetail,
    selectedCustomerId !== null
  );

  const result = customersResource.data;
  const customers = result?.customers ?? [];
  const total = result?.total ?? 0;
  const customer = detailResource.data?.customer;

  const warnings = result
    ? [
        ...(result.summary.duplicate_customer_ids > 0
          ? [
              `${formatCount(result.summary.duplicate_customer_ids)} duplicate Customer ID record(s). Purchase history cannot be uniquely associated for these IDs.`,
            ]
          : []),
        ...(result.summary.rows_missing_customer_id > 0
          ? [
              `${formatCount(result.summary.rows_missing_customer_id)} customer record(s) have no Customer ID.`,
            ]
          : []),
      ]
    : [];

  const customerColumns: TableColumn<Customer>[] = [
    {
      key: "customer_name",
      label: "Customer",
      sortable: false,
      render: (_value, row) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!row.customer_id || row.duplicate_customer_id}
          onClick={() => row.customer_id && setSelectedCustomerId(row.customer_id)}
        >
          {row.customer_name || "Unnamed customer"}
        </Button>
      ),
    },
    { key: "customer_id", label: "Customer ID" },
    { key: "phone1", label: "Phone 1" },
    { key: "phone2", label: "Phone 2" },
    { key: "first_visit", label: "First visit" },
    { key: "last_visit", label: "Last visit" },
    {
      key: "expenditure",
      label: "Expenditure",
      align: "right",
      render: (_value, row) => formatCurrency(row.expenditure),
    },
    {
      key: "total_bills",
      label: "Bills",
      align: "right",
      render: (_value, row) => formatCount(row.total_bills),
    },
    {
      key: "points",
      label: "Points",
      align: "right",
      render: (_value, row) => formatCount(row.points),
    },
  ];

  const transactionColumns: TableColumn<Transaction>[] = [
    { key: "bill_no", label: "Bill No" },
    { key: "date", label: "Date", sortable: false },
    { key: "time", label: "Time" },
    { key: "payment_mode", label: "Payment mode" },
    {
      key: "item_count",
      label: "Lines",
      align: "right",
      render: (value) => formatCount(value as number),
    },
    {
      key: "final_total",
      label: "Collected",
      align: "right",
      render: (value) => formatCurrency(value as string | null),
    },
  ];

  const itemColumns: TableColumn<TransactionItem>[] = [
    { key: "item", label: "Item" },
    { key: "shade", label: "Shade / Variant" },
    { key: "quantity", label: "Qty", align: "right" },
    {
      key: "total",
      label: "Recorded revenue",
      align: "right",
      render: (value) => formatCurrency(value),
    },
    {
      key: "profit",
      label: "Recorded profit",
      align: "right",
      render: (value) => formatCurrency(value),
    },
  ];

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchDraft.trim());
    setOffset(0);
  }

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">CUSTOMER DIRECTORY / PURCHASE HISTORY</p>
          <h2>Customers</h2>
          <p>
            Customer profiles and matched bill history from the cached sales
            dataset.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void customersResource.refresh()}
          disabled={customersResource.loading}
        >
          {customersResource.loading ? "Loading..." : "Refresh"}
        </Button>
      </div>

      <SectionHeader
        title="Customer records"
        description="Profile fields are shown only on this dedicated page; customer details remain excluded from generic audit output."
      />

      {customersResource.loading && (
        <p className="data-message" role="status">Loading customers...</p>
      )}
      {customersResource.error && (
        <div className="data-error" role="alert">
          <p>Customer records could not be loaded.</p>
          <p>{customersResource.error}</p>
        </div>
      )}
      {result && (
        <>
          <DataQualityNotice warnings={warnings} />
          <div className="metrics-grid">
            <MetricCard
              label="Customer records"
              value={formatCount(result.summary.customer_count)}
              detail="From the cached Customers worksheet"
            />
            <MetricCard
              label="Matching search"
              value={formatCount(total)}
              detail="Name, ID or phone number"
            />
            <MetricCard
              label="Duplicate customer IDs"
              value={formatCount(result.summary.duplicate_customer_ids)}
              detail="History stays unlinked when ambiguous"
            />
            <MetricCard
              label="Missing customer IDs"
              value={formatCount(result.summary.rows_missing_customer_id)}
              detail="Profile records without an ID"
            />
          </div>

          <form className="analytics-query-controls" onSubmit={applySearch}>
            <label>
              <span>Search customers</span>
              <input
                type="search"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                placeholder="Name, customer ID or phone number"
              />
            </label>
            <Button type="submit" variant="outline" size="sm">
              Search
            </Button>
            {search && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchDraft("");
                  setSearch("");
                  setOffset(0);
                }}
              >
                Clear
              </Button>
            )}
          </form>

          <DataTable
            columns={customerColumns}
            data={customers}
            rowKey={(row) => `${row.sheet_row}-${row.customer_id ?? "missing"}`}
            emptyMessage={
              search
                ? "No customer matches this search."
                : "No customer records are available."
            }
          />
          {total > PAGE_SIZE && (
            <div className="transaction-server-pagination">
              <span>
                Showing {formatCount(offset + 1)}–
                {formatCount(Math.min(offset + PAGE_SIZE, total))} of{" "}
                {formatCount(total)}
              </span>
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={offset === 0 || customersResource.loading}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={offset + PAGE_SIZE >= total || customersResource.loading}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {selectedCustomerId && (
        <div className="transaction-detail-backdrop">
          <section
            className="transaction-detail-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-detail-title"
          >
            <div className="transaction-detail-heading">
              <div>
                <p className="eyebrow">CUSTOMER PROFILE</p>
                <h3 id="customer-detail-title">
                  {customer?.customer_name ?? selectedCustomerId}
                </h3>
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Close customer profile"
                onClick={() => setSelectedCustomerId(null)}
              >
                <X size={16} aria-hidden="true" />
              </Button>
            </div>

            {detailResource.loading && (
              <p className="data-message" role="status">
                Loading customer profile...
              </p>
            )}
            {detailResource.error && (
              <div className="data-error" role="alert">
                {detailResource.error}
              </div>
            )}
            {customer && (
              <>
                <dl className="transaction-detail-metrics">
                  <div><dt>Customer ID</dt><dd>{customer.customer_id || "—"}</dd></div>
                  <div><dt>Phone 1</dt><dd>{customer.phone1 || "—"}</dd></div>
                  <div><dt>Phone 2</dt><dd>{customer.phone2 || "—"}</dd></div>
                  <div><dt>First visit</dt><dd>{customer.first_visit || "—"}</dd></div>
                  <div><dt>Last visit</dt><dd>{customer.last_visit || "—"}</dd></div>
                  <div><dt>Recorded expenditure</dt><dd>{formatCurrency(customer.expenditure)}</dd></div>
                  <div><dt>Recorded total bills</dt><dd>{formatCount(customer.total_bills)}</dd></div>
                  <div><dt>Points</dt><dd>{formatCount(customer.points)}</dd></div>
                </dl>

                <section className="overview-table-section">
                  <SectionHeader
                    title="Purchase history"
                    description="Transactions linked through Bills.Customer ID; recorded bill totals and item values are preserved."
                  />
                  <DataTable
                    columns={transactionColumns}
                    data={detailResource.data?.transactions ?? []}
                    rowKey={(row) => `${row.sheet_row}-${row.bill_no ?? "missing"}`}
                    emptyMessage="No uniquely matched transactions are available for this customer."
                  />
                </section>

                {(detailResource.data?.transactions.length ?? 0) > 0 && (
                  <section className="overview-table-section">
                    <SectionHeader
                      title="Purchased items"
                      description="Recorded line revenue and profit"
                    />
                    <DataTable
                      columns={itemColumns}
                      data={detailResource.data?.transactions.flatMap(
                        (transaction) => transaction.items
                      ) ?? []}
                      rowKey={(row) => `${row.sheet_row}-${row.item}-${row.shade}`}
                      emptyMessage="No uniquely matched item lines are available."
                    />
                  </section>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
