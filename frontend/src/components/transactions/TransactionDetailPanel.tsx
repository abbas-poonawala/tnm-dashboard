import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import DataTable from "../DataTable";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { Button } from "../ui/button";
import type { ApiResource } from "../../hooks/useApiResource";
import { formatCurrency } from "../../lib/format";
import type { TransactionDetail } from "../../services/api";
import { billItemColumns } from "./billItemColumns";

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
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    const scrollPosition = { x: window.scrollX, y: window.scrollY };
    const previousFocus = document.activeElement as HTMLElement | null;
    const hasVisibleScrollbar =
      window.innerWidth > document.documentElement.clientWidth;
    if (hasVisibleScrollbar) {
      document.documentElement.classList.add("detail-drawer-open");
    }
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus({ preventScroll: true });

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
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
      if (hasVisibleScrollbar) {
        document.documentElement.classList.remove("detail-drawer-open");
      }
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus({ preventScroll: true });
      window.scrollTo({
        left: scrollPosition.x,
        top: scrollPosition.y,
        behavior: "instant",
      });
    };
  }, []);

  return createPortal(
    <div className="transaction-detail-backdrop">
      <section
        ref={panelRef}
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
            ref={closeButtonRef}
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
              columns={billItemColumns}
              data={allItems}
              rowKey={(item) => `${item.sheet_row}-${item.item}-${item.shade}`}
              emptyMessage="No uniquely matched item lines are available for this bill."
            />
          </>
        )}
      </section>
    </div>,
    document.body
  );
}
