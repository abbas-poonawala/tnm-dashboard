import type { TableColumn } from "../DataTable";
import { formatCount, formatCurrency } from "../../lib/format";
import { formatDateLabel } from "../../lib/dates";
import type {
  DeadStockRow,
  IncomingStockResponse,
  InventoryRiskRow,
  Product,
} from "../../services/api";

export const incomingColumns: TableColumn<IncomingStockResponse["records"][number]>[] = [
  { key: "date", label: "Received at" },
  { key: "item", label: "Item" },
  { key: "shade", label: "Shade / Variant" },
  { key: "quantity", label: "Qty received (units)", align: "right", render: (value) => formatCount(value as string | null) },
  { key: "stock_before", label: "Stock before", align: "right", render: (value) => String(value ?? "—") },
  { key: "stock_after", label: "Stock after", align: "right", render: (value) => String(value ?? "—") },
];

export const deadStockColumns: TableColumn<DeadStockRow>[] = [
  { key: "item", label: "Item" },
  { key: "shade", label: "Shade / Variant" },
  {
    key: "last_sale_date",
    label: "Last sale",
    render: (value) => value ? formatDateLabel(String(value)) : "Never sold",
  },
  { key: "total_stock_units", label: "Stock units", align: "right", render: (value) => formatCount(value as number) },
  { key: "stock_value_at_cost", label: "Stock value at cost", align: "right", render: (value) => formatCurrency(value as string | null) },
];

const riskLabels: Record<InventoryRiskRow["risk"], string> = {
  stocked_out: "Stocked out",
  high: "High risk",
  medium: "Medium risk",
  low: "Low risk",
  healthy: "Healthy",
};

export const riskColumns: TableColumn<InventoryRiskRow>[] = [
  {
    key: "item",
    label: "Item",
    render: (value, row) => (
      <span className="table-stack">
        {String(value)}
        <span className="table-secondary-text">{row.category} · {row.shade || "No shade"}</span>
      </span>
    ),
  },
  {
    key: "risk",
    label: "Risk",
    render: (value) => (
      <span className={`risk-badge risk-badge--${String(value)}`}>
        {riskLabels[value as InventoryRiskRow["risk"]]}
      </span>
    ),
  },
  { key: "days_of_stock", label: "Days left", align: "right", render: (value) => `${formatCount(Number(value))} days` },
  { key: "units_per_day", label: "Units / day", align: "right", render: (value) => formatCount(Number(value)) },
  { key: "stock_units", label: "Stock units", align: "right", render: (value) => formatCount(value as number) },
  { key: "units_sold", label: "Units sold", align: "right", render: (value) => formatCount(value as string) },
];

export const stockColumns: TableColumn<Product>[] = [
  { key: "item", label: "Item" },
  { key: "shade", label: "Shade / Variant" },
  { key: "barcode", label: "Barcode" },
  {
    key: "total_stock_units",
    label: "Total units",
    align: "right",
    render: (_value, row) => formatCount(row.total_stock_units ?? null),
  },
  {
    key: "cost_price",
    label: "Cost price",
    align: "right",
    render: (_value, row) => formatCurrency(row.cost_price ?? null),
  },
  {
    key: "stock_value_at_cost",
    label: "Stock value at cost",
    align: "right",
    render: (_value, row) => formatCurrency(row.stock_value_at_cost ?? null),
  },
  { key: "hook_stock", label: "Hook Stock", align: "right", render: (_value, row) => formatCount(row.hook_stock) },
  { key: "upind", label: "UpIND", align: "right", render: (_value, row) => formatCount(row.upind) },
  { key: "uppack", label: "UpPACK", align: "right", render: (_value, row) => formatCount(row.uppack) },
  { key: "hook_bhiwandi", label: "Bhiwandi", align: "right", render: (_value, row) => formatCount(row.hook_bhiwandi) },
  { key: "alerts", label: "Hooks Alert", render: (_value, row) => row.alerts?.trim() || "—" },
];
