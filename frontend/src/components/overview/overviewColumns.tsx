import type { TableColumn } from "../DataTable";
import { formatCount, formatCurrency } from "../../lib/format";
import type { OverviewAnalytics, Product } from "../../services/api";

export const stockColumns: TableColumn<Product>[] = [
  { key: "item", label: "Item" },
  { key: "shade", label: "Shade / variant" },
  { key: "hook_stock", label: "Hook stock", align: "right", render: (value) => formatCount(value as number | null) },
  { key: "upind", label: "UpIND", align: "right", render: (value) => formatCount(value as number | null) },
  { key: "uppack", label: "UpPACK", align: "right", render: (value) => formatCount(value as number | null) },
  { key: "hook_bhiwandi", label: "Bhiwandi", align: "right", render: (value) => formatCount(value as number | null) },
];

export const categoryColumns: TableColumn<OverviewAnalytics["category_breakdown"][number]>[] = [
  { key: "category", label: "Category" },
  { key: "matched_product_revenue", label: "Recorded product revenue", align: "right", render: (value) => formatCurrency(value as string) },
  { key: "recorded_item_profit", label: "Recorded item profit", align: "right", render: (value) => formatCurrency(value as string) },
  { key: "quantity_sold", label: "Qty sold", align: "right", render: (value) => formatCount(value as string) },
  { key: "bill_count", label: "Bills", align: "right", render: (value) => formatCount(value as number) },
];

export const topProductColumns: TableColumn<OverviewAnalytics["top_products"][number]>[] = [
  { key: "category", label: "Category" },
  { key: "item", label: "Product" },
  { key: "shade", label: "Shade / variant" },
  { key: "matched_product_revenue", label: "Recorded revenue", align: "right", render: (value) => formatCurrency(value as string) },
  { key: "recorded_item_profit", label: "Recorded profit", align: "right", render: (value) => formatCurrency(value as string) },
  { key: "quantity_sold", label: "Qty sold", align: "right", render: (value) => formatCount(value as string) },
];
