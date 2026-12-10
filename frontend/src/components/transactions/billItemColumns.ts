import type { TableColumn } from "../DataTable";
import { formatCurrency } from "../../lib/format";
import type { TransactionItem } from "../../services/api";

export const billItemColumns: TableColumn<TransactionItem>[] = [
  { key: "bill_no", label: "Bill No" },
  { key: "customer_id", label: "Customer ID" },
  { key: "item", label: "Item" },
  { key: "shade", label: "Shade / Variant" },
  { key: "quantity", label: "Qty", align: "right" },
  {
    key: "original_price",
    label: "Original Price",
    align: "right",
    render: (value) => formatCurrency(value),
  },
  {
    key: "price",
    label: "Price",
    align: "right",
    render: (value) => formatCurrency(value),
  },
  { key: "reason_of_change", label: "Reason of Change" },
  {
    key: "profit",
    label: "Profit",
    align: "right",
    render: (value) => formatCurrency(value),
  },
  {
    key: "total",
    label: "Total",
    align: "right",
    render: (value) => formatCurrency(value),
  },
  { key: "line_type", label: "Line Type" },
];
