import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, RotateCcw, Trash2 } from "lucide-react";
import DataTable, { type TableColumn } from "../DataTable";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { Button } from "../ui/button";
import { downloadCsv } from "../../lib/csv";
import { formatCount, formatCurrency } from "../../lib/format";
import type { RestockAnalysisRow } from "../../services/api";
import {
  RestockBadge,
  RestockItemCell,
  RestockReason,
} from "./RestockShared";
import type { RestockRecommendation } from "../../services/api";

export type RestockDraft = {
  selected: boolean;
  quantity: number;
  source: string;
  note: string;
};

export type RestockDrafts = Record<string, RestockDraft>;

type SmartRestockRow = RestockAnalysisRow & {
  selected: boolean;
  quantity: number;
  source: string;
  reason: string;
  note: string;
};

type SmartRestockProps = {
  resultRows: RestockAnalysisRow[];
  drafts: RestockDrafts;
  onChange: (key: string, patch: Partial<RestockDraft>) => void;
  onRemove: (key: string) => void;
  onReset: () => void;
  onSave: () => void;
  saving: boolean;
  canSave: boolean;
};

const csvColumns = [
  { key: "category", label: "Category" },
  { key: "item", label: "Item" },
  { key: "shade", label: "Shade" },
  { key: "quantity", label: "Quantity" },
  { key: "source", label: "Restock from" },
  { key: "supplier", label: "Supplier" },
  { key: "note", label: "Notes" },
  { key: "reason", label: "Reason" },
];

function sourceLabel(value: string): string {
  if (value === "loft_or_bhiwandi") return "Loft or Bhiwandi";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default function SmartRestock({
  resultRows,
  drafts,
  onChange,
  onRemove,
  onReset,
  onSave,
  saving,
  canSave,
}: SmartRestockProps) {
  const [filter, setFilter] = useState<"all" | RestockRecommendation>("all");
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

  const rows = useMemo(() => resultRows.filter((row) => (
    filter === "all" || row.recommendation === filter
  )), [resultRows, filter]);
  const selectedRows = rows.filter((row) => drafts[row.key]?.selected);
  const selectedQuantity = selectedRows.reduce(
    (sum, row) => sum + (drafts[row.key]?.quantity ?? 0), 0,
  );
  const estimatedCost = selectedRows.reduce((total, row) => {
    const cost = Number(row.estimated_cost);
    return total + (Number.isFinite(cost) ? cost : 0);
  }, 0);

  useEffect(() => () => {
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
  }, []);

  const columns: TableColumn<SmartRestockRow>[] = [
    {
      key: "selected",
      label: "Include",
      sortable: false,
      render: (_value, row) => (
        <input
          type="checkbox"
          checked={Boolean(drafts[row.key]?.selected)}
          onChange={(event) => onChange(row.key, { selected: event.target.checked })}
          aria-label={`Include ${row.item} ${row.shade}`}
        />
      ),
    },
    {
      key: "item",
      label: "Item / shade",
      sortable: false,
      render: (_value, row) => <RestockItemCell row={row} />,
    },
    {
      key: "recommendation",
      label: "Advice",
      sortable: false,
      render: (_value, row) => <RestockBadge row={row} />,
    },
    {
      key: "quantity",
      label: "Qty (units)",
      sortable: false,
      render: (_value, row) => (
        <input
          className="restock-quantity-input"
          type="number"
          min={0}
          step={row.packet_size && row.packet_size > 1 ? row.packet_size : 1}
          value={drafts[row.key]?.quantity ?? row.suggested_quantity}
          onChange={(event) => onChange(row.key, {
            quantity: Math.max(0, Number(event.target.value) || 0),
          })}
          aria-label={`Quantity for ${row.item} ${row.shade}`}
        />
      ),
    },
    {
      key: "source",
      label: "Restock from",
      sortable: false,
      render: (_value, row) => (
        <select
          value={drafts[row.key]?.source ?? row.suggested_source}
          onChange={(event) => onChange(row.key, { source: event.target.value })}
          aria-label={`Restock source for ${row.item} ${row.shade}`}
        >
          <option value="loft">Loft</option>
          <option value="bhiwandi">Bhiwandi</option>
          <option value="supplier">Supplier</option>
          <option value="loft_or_bhiwandi">Choose loft or Bhiwandi</option>
          <option value="review">Review first</option>
        </select>
      ),
    },
    {
      key: "supplier",
      label: "Supplier",
      sortable: false,
      render: (_value, row) => row.supplier || "—",
    },
    {
      key: "reason",
      label: "Why / stock health",
      sortable: false,
      render: (_value, row) => <RestockReason row={row} />,
    },
    {
      key: "note",
      label: "Notes",
      sortable: false,
      render: (_value, row) => (
        <input
          type="text"
          value={drafts[row.key]?.note ?? ""}
          placeholder="Add a note"
          onChange={(event) => onChange(row.key, { note: event.target.value })}
          aria-label={`Note for ${row.item} ${row.shade}`}
        />
      ),
    },
    {
      key: "key",
      label: "Remove",
      sortable: false,
      render: (_value, row) => (
        <button
          type="button"
          className="restock-remove-button"
          onClick={() => onRemove(row.key)}
          aria-label={`Remove ${row.item} ${row.shade}`}
          title="Remove from smart list"
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      ),
    },
  ];

  function exportSelected() {
    const data = selectedRows.map((row) => ({
      category: row.category,
      item: row.item,
      shade: row.shade,
      quantity: drafts[row.key]?.quantity ?? row.suggested_quantity,
      source: drafts[row.key]?.source ?? row.suggested_source,
      supplier: row.supplier,
      note: drafts[row.key]?.note ?? "",
      reason: row.recommendation_reason,
    }));
    downloadCsv("tnm-smart-restock-list.csv", csvColumns, data);
  }

  async function copySelected() {
    const lines = selectedRows.map((row) => {
      const draft = drafts[row.key];
      return [
        `${row.category} / ${row.item} / ${row.shade || "No shade"}`,
        `${draft.quantity} units`,
        sourceLabel(draft.source),
        row.supplier || "No supplier",
        draft.note,
      ].filter(Boolean).join(" | ");
    });
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section>
      <SectionHeader
        title="Smart restock list"
        description="Suggestions use sales speed, stock age, backup stock, and incoming units. Edit quantities and sources before copying or exporting."
        action={(
          <div className="restock-smart-actions">
            <Button type="button" variant="outline" size="sm" onClick={onReset}>
              <RotateCcw size={14} aria-hidden="true" /> Reset edits
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void copySelected()}
              disabled={selectedRows.length === 0}
            >
              <Copy size={14} aria-hidden="true" /> {copied ? "Copied" : "Copy selected"}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={exportSelected}
              disabled={selectedRows.length === 0}
            >
              Export selected
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onSave}
              disabled={!canSave || saving}
              title={!canSave ? "Select at least one item and choose Loft, Bhiwandi, or Supplier for every selected item." : undefined}
            >
              {saving ? "Saving..." : "Save to Restock Log"}
            </Button>
          </div>
        )}
      />
      <div className="restock-smart-summary">
        <label>
          <span>Show</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
            <option value="all">All suggestions</option>
            <option value="restock_now">Restock now</option>
            <option value="move_stock">Move stock</option>
            <option value="small_refill">Small refill</option>
            <option value="review">Review first</option>
            <option value="no_action">No action</option>
          </select>
        </label>
        <p>
          <strong>{formatCount(selectedRows.length)}</strong> selected
          {" · "}<strong>{formatCount(selectedQuantity)}</strong> units
          {" · "}<strong>{formatCurrency(String(estimatedCost))}</strong> estimated cost
        </p>
        <small>Cost uses recorded unit cost where available. Moving stock is not a new purchase.</small>
      </div>
      {resultRows.length === 0 ? (
        <StateMessage variant="empty">
          No suggestions right now. Add an item from Low stock if you want to review it manually.
        </StateMessage>
      ) : rows.length === 0 ? (
        <StateMessage variant="empty">No suggestions in this group.</StateMessage>
      ) : (
        <DataTable
          columns={columns}
          data={rows.map((row) => ({
            ...row,
            selected: Boolean(drafts[row.key]?.selected),
            quantity: drafts[row.key]?.quantity ?? row.suggested_quantity,
            source: drafts[row.key]?.source ?? row.suggested_source,
            reason: row.recommendation_reason,
            note: drafts[row.key]?.note ?? "",
          }))}
          rowKey={(row) => row.key}
          initialPageSize={25}
          emptyMessage="No suggestions match this filter."
        />
      )}
    </section>
  );
}
