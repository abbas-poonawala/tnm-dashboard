import { Button } from "../ui/button";
import type { TableColumn } from "../DataTable";
import { formatCount, formatCurrency } from "../../lib/format";
import type { SalesIssue, Transaction } from "../../services/api";

export function createTransactionColumns(
  onSelect: (billNo: string) => void
): TableColumn<Transaction>[] {
  return [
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
          onClick={() => row.bill_no && onSelect(row.bill_no)}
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
}

export const issueColumns: TableColumn<SalesIssue>[] = [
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
