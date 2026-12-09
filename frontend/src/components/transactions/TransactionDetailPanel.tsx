import { useEffect } from "react";
import { X } from "lucide-react";
import DataTable, { type TableColumn } from "../DataTable";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { Button } from "../ui/button";
import type { ApiResource } from "../../hooks/useApiResource";
import { formatCurrency } from "../../lib/format";
import type { TransactionDetail, TransactionItem } from "../../services/api";

const itemColumns: TableColumn<TransactionItem>[] = [
  { key: "item", label: "Item" },
  { key: "shade", label: "Shade / Variant" },
  { key: "quantity", label: "Qty", align: "right" },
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

type TransactionDetailPanelProps = {
  billNo: string;
  resource: ApiResource<TransactionDetail>;
  onClose: () => void;
};

export default function TransactionDetailPanel({
  billNo,
  resource,
  onClose,
}: TransactionDetailPanelProps) {
  const selectedTransactions = (resource.data?.records ?? []).filter(
    (transaction) => transaction.bill_no === billNo
  );
  const selected = selectedTransactions[0];
  const allItems = selectedTransactions.flatMap((transaction) => transaction.items);
  const selectedHasDuplicate = selectedTransactions.some(
    (transaction) => transaction.duplicate_bill_number
  );

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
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
            <h3 id="transaction-detail-title">{billNo}</h3>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Close transaction details"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </Button>
        </div>

        {resource.loading && (
          <StateMessage variant="loading">Loading bill details...</StateMessage>
        )}
        {resource.error && (
          <StateMessage variant="error" title="Could not load bill details.">
            {resource.error}
          </StateMessage>
        )}
        {!resource.loading && selected && (
          <>
            <dl className="transaction-detail-metrics">
              <div><dt>Date &amp; time</dt><dd>{selected.date} {selected.time}</dd></div>
              <div><dt>Payment mode</dt><dd>{selected.payment_mode || "—"}</dd></div>
              <div><dt>Collected bill value</dt><dd>{formatCurrency(selected.final_total)}</dd></div>
              <div><dt>Recorded bill profit</dt><dd>{formatCurrency(selected.total_profit)}</dd></div>
              <div><dt>Courier charges</dt><dd>{formatCurrency(selected.courier_charges ?? "0")}</dd></div>
              <div><dt>GPay charges</dt><dd>{formatCurrency(selected.gpay_charges ?? "0")}</dd></div>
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
  );
}
