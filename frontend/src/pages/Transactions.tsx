import PageIntro from "../components/PageIntro";
import { useCallback, useMemo, useState } from "react";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable from "../components/DataTable";
import FilterBar from "../components/FilterBar";
import ServerPagination from "../components/ServerPagination";
import SectionHeader from "../components/SectionHeader";
import PageTabs, { TabPanel } from "../components/PageTabs";
import StateMessage from "../components/StateMessage";
import TransactionDetailPanel from "../components/transactions/TransactionDetailPanel";
import {
  createTransactionColumns,
  issueColumns,
} from "../components/transactions/transactionColumns";
import { Button } from "../components/ui/button";
import { useApiResource } from "../hooks/useApiResource";
import { formatCount } from "../lib/format";
import {
  getSalesIssues,
  getSalesSummary,
  getTransaction,
  getTransactions,
  exportPath,
  type Transaction,
} from "../services/api";

const PAGE_SIZE_OPTIONS = [5, 10, 25, 100];
const EMPTY_TRANSACTIONS: Transaction[] = [];

const TABS = [
  { id: "bills", label: "Bills" },
  { id: "data-quality", label: "Data quality" },
] as const;

type TransactionTab = (typeof TABS)[number]["id"];

export default function Transactions() {
  const [offset, setOffset] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState("");
  const [paymentMode, setPaymentMode] = useState("all");
  const [selectedBillNo, setSelectedBillNo] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TransactionTab>("bills");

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
  const salesSummaryResource = useApiResource(
    "sales-summary",
    useCallback(() => getSalesSummary(), [])
  );
  const salesIssuesResource = useApiResource(
    "sales-issues",
    useCallback(() => getSalesIssues(), [])
  );
  const detailResource = useApiResource(
    `sales-transaction:${selectedBillNo ?? "none"}`,
    useCallback(() => getTransaction(selectedBillNo ?? ""), [selectedBillNo]),
    selectedBillNo !== null
  );

  const transactions = transactionsResource.data?.transactions ?? EMPTY_TRANSACTIONS;
  const paymentModes = transactionsResource.data?.available_payment_modes ?? [];
  const columns = useMemo(
    () => createTransactionColumns(setSelectedBillNo),
    []
  );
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

  return (
    <div className="overview-page">
      <PageIntro>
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
          onClick={() => {
            void transactionsResource.refresh();
            void salesSummaryResource.refresh();
            void salesIssuesResource.refresh();
          }}
          disabled={transactionsResource.loading || salesSummaryResource.loading || salesIssuesResource.loading}
        >
          {transactionsResource.loading ? "Refreshing..." : "Refresh"}
        </Button>
      </PageIntro>

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Transaction views"
        idPrefix="transactions"
      />

      <TabPanel
        id="transactions-panel-bills"
        labelledBy="transactions-tab-bills"
        active={activeTab === "bills"}
      >
      <SectionHeader
        title="Bill transactions"
        description={`${formatCount(total)} matching bills of ${formatCount(overallTotal)} total bills`}
        action={
          <FilterBar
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
        }
      />

      {transactionsResource.loading && (
        <StateMessage variant="loading">Loading transactions...</StateMessage>
      )}
      {transactionsResource.error && (
        <StateMessage variant="error" title="Could not load transactions.">
          {transactionsResource.error}
        </StateMessage>
      )}
      {transactionsResource.data && !transactionsResource.error && (
        <>
          <DataTable
            key={pageSize}
            columns={columns}
            data={transactions}
            rowKey={(row) => `${row.sheet_row}-${row.bill_no ?? "missing"}`}
            pagination={false}
            exportFileName="tnm-transactions.csv"
            exportPath={exportPath("transactions", {
              search: search.trim(), payment_mode: paymentMode === "all" ? "" : paymentMode,
            })}
            initialPageSize={pageSize}
            emptyMessage={
              total === 0 && !search && paymentMode === "all"
                ? "No transactions are available."
                : "No transactions match this search or payment mode."
            }
          />
          <ServerPagination
            offset={offset}
            pageSize={pageSize}
            total={total}
            loading={transactionsResource.loading}
            onOffsetChange={setOffset}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setOffset(0);
            }}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            pageSizeLabel="Bills per page"
            itemLabel="matching bills"
            emptyMessage="No matching bills"
          />
        </>
      )}
      </TabPanel>

      <TabPanel
        id="transactions-panel-data-quality"
        labelledBy="transactions-tab-data-quality"
        active={activeTab === "data-quality"}
      >
        {salesSummaryResource.loading && (
          <StateMessage variant="loading">Loading sales data-quality summary...</StateMessage>
        )}
        {salesSummaryResource.error && (
          <StateMessage variant="error" title="Could not load sales data-quality summary.">
            {salesSummaryResource.error}
          </StateMessage>
        )}
        {salesSummary && <DataQualityNotice warnings={salesWarnings} />}

      <section className="overview-table-section">
        <SectionHeader
          title="Sales data-quality issues"
          description="Read-only audit findings; customer names and phone numbers are not included."
        />
        {salesIssuesResource.loading && (
          <StateMessage variant="loading">Loading sales issues...</StateMessage>
        )}
        {salesIssuesResource.error && (
          <StateMessage variant="error" title="Could not load sales issues.">
            {salesIssuesResource.error}
          </StateMessage>
        )}
        {salesIssuesResource.data && (
          <DataTable
            columns={issueColumns}
            data={salesIssuesResource.data.issues}
            rowKey={(row) => row.id}
            exportFileName="tnm-sales-data-quality.csv"
            emptyMessage="No sales data-quality issues were reported."
          />
        )}
      </section>
      </TabPanel>

      {selectedBillNo && (
        <TransactionDetailPanel
          billNo={selectedBillNo}
          resource={detailResource}
          onClose={() => setSelectedBillNo(null)}
        />
      )}
    </div>
  );
}
