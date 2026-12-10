import MetricGrid from "../MetricGrid";
import { useCallback, useMemo, useState } from "react";
import { Download } from "lucide-react";
import CustomerDetailPanel from "./CustomerDetailPanel";
import DataQualityNotice from "../DataQualityNotice";
import DataTable, { type TableColumn } from "../DataTable";
import MetricCard from "../MetricCard";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { Button } from "../ui/button";
import { useAnalyticsDateRange } from "../../context/AnalyticsDateRangeContext";
import { useApiResource } from "../../hooks/useApiResource";
import { formatCount, formatCurrency } from "../../lib/format";
import { formatDateLabel } from "../../lib/dates";
import {
  getCustomer,
  getLapsedCustomers,
  type CustomerDetail,
  type LapsedCustomer,
  type LapsedCustomersResponse,
} from "../../services/api";

function csvCell(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function createLapsedColumns(
  onSelectCustomer: (customerId: string) => void
): TableColumn<LapsedCustomer>[] {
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
          onClick={() => onSelectCustomer(row.customer_id)}
        >
          {row.customer_name || "Unnamed customer"}
        </Button>
      ),
    },
    { key: "customer_id", label: "Customer ID" },
    { key: "phone1", label: "Phone 1" },
    {
      key: "last_visit",
      label: "Last visit",
      render: (value) => formatDateLabel(String(value), "numeric"),
    },
    { key: "days_since_last_visit", label: "Days since", align: "right" },
    { key: "bill_count", label: "Bills", align: "right", render: (value) => formatCount(value as number) },
    {
      key: "lifetime_value",
      label: "Total spend",
      align: "right",
      render: (value) => formatCurrency(value as string | null),
    },
  ];
}

function exportCsv(rows: LapsedCustomer[], days: number): void {
  const header = ["Customer ID", "Customer name", "Phone 1", "Last visit", "Days since last visit", "Bills", "Total spend"];
  const lines = rows.map((row) => [
    row.customer_id,
    row.customer_name,
    row.phone1,
    row.last_visit,
    row.days_since_last_visit,
    row.bill_count,
    row.lifetime_value,
  ].map(csvCell).join(","));
  const blob = new Blob([[header.map(csvCell).join(","), ...lines].join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `lapsed-customers-${days}d.csv`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function CustomerLapsed() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const [days, setDays] = useState(90);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const resource = useApiResource<LapsedCustomersResponse>(
    `customer-lapsed:${rangeKey}:${days}`,
    useCallback(() => getLapsedCustomers(range, days), [range, days])
  );
  const detailResource = useApiResource<CustomerDetail>(
    `customer:${selectedCustomerId ?? "none"}`,
    useCallback(() => getCustomer(selectedCustomerId ?? ""), [selectedCustomerId]),
    selectedCustomerId !== null
  );
  const result = resource.data;
  const columns = useMemo(
    () => createLapsedColumns(setSelectedCustomerId),
    []
  );
  const warnings = result
    ? [
        ...(result.data_quality.duplicate_customer_ids
          ? [`${formatCount(result.data_quality.duplicate_customer_ids)} customer records use the same ID and are not included.`]
          : []),
        ...(result.data_quality.missing_customer_ids
          ? [`${formatCount(result.data_quality.missing_customer_ids)} customer records have no ID and are not included.`]
          : []),
        ...(result.exclusion_reasons.missing_last_visit + result.exclusion_reasons.invalid_last_visit
          ? [`${formatCount(result.exclusion_reasons.missing_last_visit + result.exclusion_reasons.invalid_last_visit)} customers have no usable last-visit date.`]
          : []),
        ...(result.data_quality.transactions_invalid_total
          ? [`${formatCount(result.data_quality.transactions_invalid_total)} bills have invalid totals, so some total-spend values are left blank.`]
          : []),
      ]
    : [];
  const oldest = result?.customers[0];

  return (
    <>
      <SectionHeader
        title="Inactive customers"
        description="Customers whose last visit was at least the selected number of days ago."
        action={
          <div className="customer-lapsed-actions">
            <label>
              No visit for
              <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
                <option value={30}>30 days</option>
                <option value={60}>60 days</option>
                <option value={90}>90 days</option>
                <option value={180}>180 days</option>
                <option value={365}>365 days</option>
              </select>
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!result?.customers.length}
              onClick={() => result && exportCsv(result.customers, days)}
            >
              <Download size={14} aria-hidden="true" /> Export CSV
            </Button>
          </div>
        }
      />
      <DataQualityNotice warnings={warnings} />
      {resource.loading && !result && <StateMessage variant="loading">Loading inactive customers...</StateMessage>}
      {resource.error && <StateMessage variant="error" title="Could not load inactive customers.">{resource.error}</StateMessage>}
      {result && (
        <>
          <MetricGrid>
            <MetricCard label="Inactive customers" value={formatCount(result.total)} detail={`No visit for at least ${days} days`} />
            <MetricCard label="Longest time away" value={oldest ? `${formatCount(oldest.days_since_last_visit)} days` : "—"} detail={oldest?.customer_name ?? "No inactive customers"} />
            <MetricCard label="As of" value={result.as_of_date ? formatDateLabel(result.as_of_date, "numeric") : "—"} detail="End of the selected period or latest known date" />
            <MetricCard label="Missing visit dates" value={formatCount(result.exclusion_reasons.missing_last_visit + result.exclusion_reasons.invalid_last_visit + result.exclusion_reasons.future_last_visit)} detail="Missing, invalid, or future last-visit dates" />
          </MetricGrid>
          <DataTable
            columns={columns}
            data={result.customers}
            rowKey={(row) => row.customer_id}
            emptyMessage="No customers have been away this long."
          />
        </>
      )}

      {selectedCustomerId && (
        <CustomerDetailPanel
          customerId={selectedCustomerId}
          resource={detailResource}
          onClose={() => setSelectedCustomerId(null)}
        />
      )}
    </>
  );
}
