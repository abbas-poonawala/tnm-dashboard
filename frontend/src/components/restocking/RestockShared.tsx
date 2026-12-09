import { AlertTriangle, ArrowRight, PackageCheck } from "lucide-react";
import type { RestockAnalysisRow, RestockRecommendation } from "../../services/api";
import { formatCount, formatCurrency } from "../../lib/format";

const recommendationLabels: Record<RestockRecommendation, string> = {
  restock_now: "Restock now",
  move_stock: "Move stock",
  small_refill: "Small refill",
  review: "Review first",
  no_action: "No action",
};

export function RestockBadge({ row }: { row: RestockAnalysisRow }) {
  return (
    <span className={`restock-badge restock-badge--${row.recommendation}`}>
      {recommendationLabels[row.recommendation]}
    </span>
  );
}

export function StockLocationCell({
  units,
  packets,
  packetSize,
  low,
}: {
  units: number | null;
  packets?: number;
  packetSize: number | null;
  low: boolean;
}) {
  const label = packets === undefined
    ? `${formatCount(units)} units`
    : `${formatCount(packets)} packs × ${packetSize ?? "?"}`;
  return (
    <span
      className={`restock-stock-cell${low ? " is-low" : ""}`}
      title={packets === undefined ? label : `${label} = ${formatCount(units)} units`}
    >
      <strong>{packets === undefined ? formatCount(units) : formatCount(packets)}</strong>
      <small>{packets === undefined ? "units" : "packs"}</small>
      {packets !== undefined && units !== null && (
        <small>{formatCount(units)} units</small>
      )}
    </span>
  );
}

export function RestockReason({ row }: { row: RestockAnalysisRow }) {
  return (
    <div className="restock-reason">
      <p>{row.recommendation_reason}</p>
      <div className="restock-reason-meta">
        <span>{formatCount(row.units_per_day == null ? null : Number(row.units_per_day))} units/day</span>
        <span>{row.days_of_stock == null ? "No cover estimate" : `${formatCount(Number(row.days_of_stock))} days left`}</span>
        <span>{row.age_days == null ? "Never sold" : `Last sale ${row.age_days} days ago`}</span>
        {row.incoming_units > 0 && <span>{formatCount(row.incoming_units)} incoming</span>}
      </div>
      {row.warnings.length > 0 && (
        <div className="restock-row-warnings">
          <AlertTriangle size={13} aria-hidden="true" />
          <span>{row.warnings.join(" ")}</span>
        </div>
      )}
    </div>
  );
}

export function AddToRestockButton({
  row,
  selected,
  onAdd,
}: {
  row: RestockAnalysisRow;
  selected: boolean;
  onAdd: (row: RestockAnalysisRow) => void;
}) {
  return (
    <button
      type="button"
      className={`restock-add-button${selected ? " is-added" : ""}`}
      onClick={() => onAdd(row)}
      disabled={selected}
      title={selected ? "Already in your smart list" : "Add this item to your smart list"}
    >
      {selected ? <PackageCheck size={15} aria-hidden="true" /> : <ArrowRight size={15} aria-hidden="true" />}
      {selected ? "Added" : "Add"}
    </button>
  );
}

export function RestockItemCell({ row }: { row: RestockAnalysisRow }) {
  return (
    <div className="restock-item-cell">
      <strong>{row.item}</strong>
      <span>{row.shade || "No shade"}{row.barcode ? ` · ${row.barcode}` : ""}</span>
      <small>{row.sub_category || row.category}</small>
    </div>
  );
}

export function RestockCost({ row }: { row: RestockAnalysisRow }) {
  return <>{formatCurrency(row.estimated_cost)}</>;
}
