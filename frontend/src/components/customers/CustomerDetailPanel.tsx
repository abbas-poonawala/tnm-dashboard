import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import DataTable, { type TableColumn } from "../DataTable";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { Button } from "../ui/button";
import type { ApiResource } from "../../hooks/useApiResource";
import { formatCount, formatCurrency } from "../../lib/format";
import type {
  CustomerDetail,
  Transaction,
  TransactionItem,
} from "../../services/api";

const transactionColumns: TableColumn<Transaction>[] = [
  { key: "bill_no", label: "Bill No" },
  { key: "date", label: "Date", sortable: false },
  { key: "time", label: "Time" },
  { key: "payment_mode", label: "Payment mode" },
  {
    key: "item_count",
    label: "Items",
    align: "right",
    render: (value) => formatCount(value as number),
  },
  {
    key: "final_total",
    label: "Bill total",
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
    label: "Sales",
    align: "right",
    render: (value) => formatCurrency(value),
  },
  {
    key: "profit",
    label: "Profit",
    align: "right",
    render: (value) => formatCurrency(value),
  },
];

type CustomerDetailPanelProps = {
  customerId: string;
  resource: ApiResource<CustomerDetail>;
  onClose: () => void;
};

export default function CustomerDetailPanel({
  customerId,
  resource,
  onClose,
}: CustomerDetailPanelProps) {
  const customer = resource.data?.customer;
  const transactions = resource.data?.transactions ?? [];
  const items = transactions.flatMap((transaction) => transaction.items);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, []);

  return (
    <div className="transaction-detail-backdrop">
      <section
        ref={panelRef}
        className="transaction-detail-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-detail-title"
      >
        <div className="transaction-detail-heading">
          <div>
            <p className="eyebrow">CUSTOMER PROFILE</p>
            <h3 id="customer-detail-title">
              {customer?.customer_name ?? customerId}
            </h3>
          </div>
          <Button
            ref={closeButtonRef}
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Close customer profile"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </Button>
        </div>

        {resource.loading && (
          <StateMessage variant="loading">Loading customer profile...</StateMessage>
        )}
        {resource.error && (
          <StateMessage variant="error" title="Could not load customer profile.">
            {resource.error}
          </StateMessage>
        )}
        {customer && (
          <>
            <dl className="transaction-detail-metrics">
              <div><dt>Customer ID</dt><dd>{customer.customer_id || "—"}</dd></div>
              <div><dt>Phone 1</dt><dd>{customer.phone1 || "—"}</dd></div>
              <div><dt>Phone 2</dt><dd>{customer.phone2 || "—"}</dd></div>
              <div><dt>First visit</dt><dd>{customer.first_visit || "—"}</dd></div>
              <div><dt>Last visit</dt><dd>{customer.last_visit || "—"}</dd></div>
              <div><dt>Total spend</dt><dd>{formatCurrency(customer.expenditure)}</dd></div>
              <div><dt>Total bills</dt><dd>{formatCount(customer.total_bills)}</dd></div>
              <div><dt>Points</dt><dd>{formatCount(customer.points)}</dd></div>
            </dl>

            <section className="overview-table-section">
              <SectionHeader
                title="Purchase history"
                description="Bills linked to this customer, with recorded totals and item values."
              />
              <DataTable
                columns={transactionColumns}
                data={transactions}
                rowKey={(row) => `${row.sheet_row}-${row.bill_no ?? "missing"}`}
                emptyMessage="No bills could be matched to this customer."
              />
            </section>

            {transactions.length > 0 && (
              <section className="overview-table-section">
                <SectionHeader
                  title="Purchased items"
                  description="Items bought, with recorded sales and profit"
                />
                <DataTable
                  columns={itemColumns}
                  data={items}
                  rowKey={(row) => `${row.sheet_row}-${row.item}-${row.shade}`}
                  emptyMessage="No items could be matched to this customer."
                />
              </section>
            )}
          </>
        )}
      </section>
    </div>
  );
}
