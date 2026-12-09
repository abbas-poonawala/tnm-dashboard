import { useCallback, useState } from "react";
import { Download } from "lucide-react";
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
  getLapsedCustomers,
  type LapsedCustomer,
  type LapsedCustomersResponse,
} from "../../services/api";

const columns: TableColumn<LapsedCustomer>[] = [
  { key: "customer_name", label: "Customer" },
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
    label: "Lifetime value",
    align: "right",
    render: (value) => formatCurrency(value as string | null),
  },
];

function csvCell(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function exportCsv(rows: LapsedCustomer[], days: number): void {
  const header = ["Customer ID", "Customer name", "Phone 1", "Last visit", "Days since last visit", "Bills", "Lifetime value"];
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
  const resource = useApiResource<LapsedCustomersResponse>(
    `customer-lapsed:${rangeKey}:${days}`,
    useCallback(() => getLapsedCustomers(range, days), [range, days])
  );
  const result = resource.data;
  const warnings = result
    ? [
        ...(result.data_quality.duplicate_customer_ids
          ? [`${formatCount(result.data_quality.duplicate_customer_ids)} duplicated Customer ID(s) are excluded.`]
          : []),
        ...(result.data_quality.missing_customer_ids
          ? [`${formatCount(result.data_quality.missing_customer_ids)} customer record(s) without an ID are excluded.`]
          : []),
        ...(result.exclusion_reasons.missing_last_visit + result.exclusion_reasons.invalid_last_visit
          ? [`${formatCount(result.exclusion_reasons.missing_last_visit + result.exclusion_reasons.invalid_last_visit)} customer(s) have no usable Last Visit date.`]
          : []),
        ...(result.data_quality.transactions_invalid_total
          ? [`${formatCount(result.data_quality.transactions_invalid_total)} bill total(s) are invalid; affected lifetime values are left blank.`]
          : []),
      ]
    : [];
  const oldest = result?.customers[0];

  return (
    <>
      <SectionHeader
        title="Lapsed customers"
        description="Profile Last Visit dates determine lapse; names and phone numbers remain on this authenticated customer page"
        action={
          <div className="customer-lapsed-actions">
            <label>
              Lapsed after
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
      {resource.loading && !result && <StateMessage variant="loading">Loading lapsed customers...</StateMessage>}
      {resource.error && <StateMessage variant="error" title="Could not load lapsed customers.">{resource.error}</StateMessage>}
      {result && (
        <>
          <div className="metrics-grid">
            <MetricCard label="Lapsed customers" value={formatCount(result.total)} detail={`No visit for at least ${days} days`} />
            <MetricCard label="Longest lapse" value={oldest ? `${formatCount(oldest.days_since_last_visit)} days` : "—"} detail={oldest?.customer_name ?? "No lapsed customers"} />
            <MetricCard label="As of" value={result.as_of_date ? formatDateLabel(result.as_of_date, "numeric") : "—"} detail="Selected range end or latest known date" />
            <MetricCard label="Unassessable" value={formatCount(result.exclusion_reasons.missing_last_visit + result.exclusion_reasons.invalid_last_visit + result.exclusion_reasons.future_last_visit)} detail="Missing, invalid, or future Last Visit" />
          </div>
          <DataTable
            columns={columns}
            data={result.customers}
            rowKey={(row) => row.customer_id}
            emptyMessage="No customers meet this lapse threshold."
          />
        </>
      )}
    </>
  );
}
