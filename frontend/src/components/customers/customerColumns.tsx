import { Button } from "../ui/button";
import type { TableColumn } from "../DataTable";
import { formatCount, formatCurrency } from "../../lib/format";
import type { Customer } from "../../services/api";

export function createCustomerColumns(
  onSelect: (customerId: string) => void
): TableColumn<Customer>[] {
  return [
    {
      key: "customer_name",
      label: "Customer",
      sortable: false,
      render: (_value, row) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!row.customer_id || row.duplicate_customer_id}
          onClick={() => row.customer_id && onSelect(row.customer_id)}
        >
          {row.customer_name || "Unnamed customer"}
        </Button>
      ),
    },
    { key: "customer_id", label: "Customer ID" },
    { key: "phone1", label: "Phone 1" },
    { key: "phone2", label: "Phone 2" },
    { key: "first_visit", label: "First visit" },
    { key: "last_visit", label: "Last visit" },
    {
      key: "expenditure",
      label: "Total spend",
      align: "right",
      render: (_value, row) => formatCurrency(row.expenditure),
    },
    {
      key: "total_bills",
      label: "Bills",
      align: "right",
      render: (_value, row) => formatCount(row.total_bills),
    },
    {
      key: "points",
      label: "Points",
      align: "right",
      render: (_value, row) => formatCount(row.points),
    },
  ];
}
