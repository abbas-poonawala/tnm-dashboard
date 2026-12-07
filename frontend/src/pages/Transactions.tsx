import { useCallback, useState } from "react";
import StateMessage from "../components/StateMessage";
import { X } from "lucide-react";
import ContextualQuip from "../components/ContextualQuip";
import DataTable, { type TableColumn } from "../components/DataTable";
import DataQualityNotice from "../components/DataQualityNotice";
import FilterToolbar from "../components/FilterToolbar";
import SectionHeader from "../components/SectionHeader";
import { Button } from "../components/ui/button";
import { useApiResource } from "../hooks/useApiResource";
import { formatCurrency, formatCount } from "../lib/format";
import {
  getTransaction,
  getSalesSummary,
  getSalesIssues,
  getTransactions,
  type SalesIssue,
  type Transaction,
  type TransactionItem,
} from "../services/api";

const PAGE_SIZE_OPTIONS = [5, 10, 25, 100];
const EMPTY_TRANSACTIONS: Transaction[] = [];

export default function Transactions() {
  const [offset, setOffset] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState("");
  const [paymentMode, setPaymentMode] = useState("all");
  const [selectedBillNo, setSelectedBillNo] = useState<string | null>(null);

  const fetchTransactions = useCallback(
    () => getTransactions(
      pageSize,
      offset,
      search.trim() || undefined,
      paymentMode === "all" ? undefined : paymentMode
    ),
    [offset, pageSize, paymentMode, search]
  );
  const transactionsResource = useApiResource(
    `sales-transactions:${pageSize}:${offset}:${search.trim()}:${paymentMode}`,
    fetchTransactions
  );
  const fetchSalesSummary = useCallback(() => getSalesSummary(), []);
  const salesSummaryResource = useApiResource(
    "sales-summary",
    fetchSalesSummary
  );
  const fetchSalesIssues = useCallback(() => getSalesIssues(), []);
  const salesIssuesResource = useApiResource(
    "sales-issues",
    fetchSalesIssues
  );
  const fetchDetail = useCallback(
    () => getTransaction(selectedBillNo ?? ""),
    [selectedBillNo]
  );
  const detailResource = useApiResource(
    `sales-transaction:${selectedBillNo ?? "none"}`,
    fetchDetail,
    selectedBillNo !== null
  );

  const transactions =
    transactionsResource.data?.transactions ?? EMPTY_TRANSACTIONS;
  const paymentModes =
    transactionsResource.data?.available_payment_modes ?? [];

  const columns: TableColumn<Transaction>[] = [
    {
      key: "bill_no",
      label: "Bill No",
      sortable: false,
      render: (_value, row) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!row.bill_no}
          onClick={() => row.bill_no && setSelectedBillNo(row.bill_no)}
        >
          {row.bill_no ?? "—"}
        </Button>
      ),
    },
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
    {
      key: "quantity",
      label: "Qty",
      align: "right",
    },
    {
      key: "price",
      label: "Unit price",
      align: "right",
      render: (value) => formatCurrency(value),
    },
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

  const issueColumns: TableColumn<SalesIssue>[] = [
    { key: "severity", label: "Severity" },
    { key: "type", label: "Issue" },
    { key: "source_sheet", label: "Source" },
    {
      key: "source_row",
      label: "Row",
      align: "right",
      render: (value) => formatCount(value as number | null),
    },
    { key: "bill_no", label: "Bill No" },
    { key: "message", label: "Details" },
    {
      key: "difference",
      label: "Difference",
      align: "right",
      render: (value) => formatCurrency(value as string | null),
    },
  ];

  const total = transactionsResource.data?.total ?? 0;
  const overallTotal = transactionsResource.data?.overall_total ?? 0;
  const salesSummary = salesSummaryResource.data;
  const salesWarnings = salesSummary
    ? [
        ...(salesSummary.issue_count > 0
          ? [`Sales checks reported ${formatCount(salesSummary.issue_count)} data-quality issues.`]
          : []),
        ...(salesSummary.reconciliation.with_residual > 0
          ? [`${formatCount(salesSummary.reconciliation.with_residual)} bills have a reconciliation residual.`]
          : []),
        ...(salesSummary.profit_reconciliation.mismatch_count > 0
          ? [`${formatCount(salesSummary.profit_reconciliation.mismatch_count)} bill profit totals do not reconcile with item profit.`]
          : []),
      ]
    : [];
  const hasPrevious = offset > 0;
  const hasNext = offset + pageSize < total;
  const details = detailResource.data?.records ?? [];
  const selectedTransactions = details.filter(
    (transaction) => transaction.bill_no === selectedBillNo
  );
  const selected = selectedTransactions[0];
  const allItems = selectedTransactions.flatMap(
    (transaction) => transaction.items
  );
  const selectedHasDuplicate = selectedTransactions.some(
    (transaction) => transaction.duplicate_bill_number
  );

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">SALES / BILL HISTORY</p>
          <h2>Transactions</h2>
          <p>
            Search bills and inspect their recorded line items.
            <ContextualQuip
              trigger={
                transactionsResource.error ||
                salesSummaryResource.error ||
                salesIssuesResource.error
                  ? "apiError"
                  : "transactionsBillIssues"
              }
              active={Boolean(
                transactionsResource.error ||
                  salesSummaryResource.error ||
                  salesIssuesResource.error ||
                  salesWarnings.length
              )}
            />
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void transactionsResource.refresh()}
          disabled={transactionsResource.loading}
        >
          {transactionsResource.loading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      <SectionHeader
        title="Bill transactions"
        description={`${formatCount(total)} matching bills of ${formatCount(overallTotal)} total bills`}
      />

      <FilterToolbar
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setOffset(0);
        }}
        searchPlaceholder="Search all bills by bill number, date or payment mode..."
        filters={
          <select
            value={paymentMode}
            onChange={(event) => {
              setPaymentMode(event.target.value);
              setOffset(0);
            }}
            aria-label="Filter by payment mode"
          >
            <option value="all">All payment modes</option>
            {paymentModes.map((mode) => (
              <option key={mode} value={mode}>{mode}</option>
            ))}
          </select>
        }
      />

      {transactionsResource.loading && (
        <StateMessage variant="loading">Loading transactions...</StateMessage>
      )}
      {transactionsResource.error && (
        <StateMessage variant="error" title="Transactions could not be loaded.">
          {transactionsResource.error}
        </StateMessage>
      )}
      {salesSummaryResource.loading && (
        <StateMessage variant="loading">
          Loading sales data-quality summary...
        </StateMessage>
      )}
      {salesSummaryResource.error && (
        <StateMessage
          variant="error"
          title="Sales data-quality summary could not be loaded."
        >
          {salesSummaryResource.error}
        </StateMessage>
      )}
      {salesSummary && <DataQualityNotice warnings={salesWarnings} />}
      {transactionsResource.data && !transactionsResource.error && (
        <>
          <DataTable
            key={pageSize}
            columns={columns}
            data={transactions}
            rowKey={(row) => `${row.sheet_row}-${row.bill_no ?? "missing"}`}
            pagination={false}
            initialPageSize={pageSize}
            emptyMessage={
              total === 0 && !search && paymentMode === "all"
                ? "No transactions are available."
                : "No transactions match this search or payment mode."
            }
          />
          <div className="transaction-server-pagination">
            <span>
              {total > 0
                ? `Showing ${formatCount(offset + 1)}–${formatCount(Math.min(offset + pageSize, total))} of ${formatCount(total)} matching bills`
                : "No matching bills"}
            </span>
            <div>
              <label className="data-table-page-size">
                <span>Show</span>
                <select
                  aria-label="Bills per page"
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setOffset(0);
                  }}
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasPrevious || transactionsResource.loading}
                onClick={() => setOffset(Math.max(0, offset - pageSize))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasNext || transactionsResource.loading}
                onClick={() => setOffset(offset + pageSize)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <section className="overview-table-section">
        <SectionHeader
          title="Sales data-quality issues"
          description="Read-only audit findings; customer names and phone numbers are not included."
        />
        {salesIssuesResource.loading && (
          <StateMessage variant="loading">Loading sales issues...</StateMessage>
        )}
        {salesIssuesResource.error && (
          <StateMessage variant="error" title="Sales issues could not be loaded.">
            {salesIssuesResource.error}
          </StateMessage>
        )}
        {salesIssuesResource.data && (
          <DataTable
            columns={issueColumns}
            data={salesIssuesResource.data.issues}
            rowKey={(row) => row.id}
            emptyMessage="No sales data-quality issues were reported."
          />
        )}
      </section>

      {selectedBillNo && (
        <div className="transaction-detail-backdrop">
          <section
            className="transaction-detail-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="transaction-detail-title"
          >
            <div className="transaction-detail-heading">
              <div>
                <p className="eyebrow">BILL DETAIL</p>
                <h3 id="transaction-detail-title">{selectedBillNo}</h3>
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Close transaction details"
                onClick={() => setSelectedBillNo(null)}
              >
                <X size={16} aria-hidden="true" />
              </Button>
            </div>

            {detailResource.loading && (
              <StateMessage variant="loading">
                Loading bill details...
              </StateMessage>
            )}
            {detailResource.error && (
              <StateMessage variant="error">
                {detailResource.error}
              </StateMessage>
            )}
            {!detailResource.loading && selected && (
              <>
                <dl className="transaction-detail-metrics">
                  <div>
                    <dt>Date &amp; time</dt>
                    <dd>{selected.date} {selected.time}</dd>
                  </div>
                  <div>
                    <dt>Payment mode</dt>
                    <dd>{selected.payment_mode || "—"}</dd>
                  </div>
                  <div>
                    <dt>Collected bill value</dt>
                    <dd>{formatCurrency(selected.final_total)}</dd>
                  </div>
                  <div>
                    <dt>Recorded bill profit</dt>
                    <dd>{formatCurrency(selected.total_profit)}</dd>
                  </div>
                  <div>
                    <dt>Courier charges</dt>
                    <dd>{formatCurrency(selected.courier_charges ?? "0")}</dd>
                  </div>
                  <div>
                    <dt>GPay charges</dt>
                    <dd>{formatCurrency(selected.gpay_charges ?? "0")}</dd>
                  </div>
                </dl>

                {selectedHasDuplicate && (
                  <div className="data-warning" role="alert">
                    This bill number is duplicated. Its item lines are not
                    matched to either bill record.
                  </div>
                )}

                <SectionHeader
                  title="Recorded bill items"
                  description="Revenue and profit are shown as recorded; current prices are not used to reprice this bill."
                />
                <DataTable
                  columns={itemColumns}
                  data={allItems}
                  rowKey={(item) => `${item.sheet_row}-${item.item}-${item.shade}`}
                  emptyMessage="No uniquely matched item lines are available for this bill."
                />
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
