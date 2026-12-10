import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import Stack from "@mui/material/Stack";
import type { ApiResource } from "../../hooks/useApiResource";
import { formatCount } from "../../lib/format";
import type { OperationsAlert, OperationsStatus } from "../../services/api";
import DataTable, { type TableColumn } from "../DataTable";
import StateMessage from "../StateMessage";
import { Button } from "../ui/button";

type AlertsPanelProps = {
  resource: ApiResource<OperationsStatus>;
};

type AlertFilter = "all" | "margin" | "stock_out";

const columns: TableColumn<OperationsAlert>[] = [
  {
    key: "type", label: "Alert",
    render: (value) => (
      <span className={`alert-type alert-type-${String(value)}`}>
        {value === "margin" ? "Low margin" : "Stock-out risk"}
      </span>
    ),
  },
  {
    key: "severity", label: "Severity",
    render: (value) => <span className={`alert-severity alert-severity-${String(value)}`}>{String(value)}</span>,
  },
  {
    key: "item", label: "Product",
    render: (_value, row) => (
      <div>
        <strong>{row.item}</strong>
        <span className="alert-product-detail">{row.shade ? `${row.shade} · ` : ""}{row.category}</span>
      </div>
    ),
  },
  {
    key: "actual", label: "Actual", align: "right",
    render: (value, row) => `${Number(value).toFixed(2)}${row.unit === "percent" ? "%" : " days"}`,
  },
  {
    key: "threshold", label: "Threshold", align: "right",
    render: (value, row) => `${Number(value).toFixed(2)}${row.unit === "percent" ? "%" : " days"}`,
  },
  { key: "message", label: "Detail" },
];

export default function AlertsPanel({ resource }: AlertsPanelProps) {
  const [filter, setFilter] = useState<AlertFilter>("all");
  const { data, loading, error, refresh } = resource;
  const alerts = useMemo(
    () => data?.alerts.alerts.filter((alert) => filter === "all" || alert.type === filter) ?? [],
    [data, filter],
  );

  return (
    <section className="operations-panel" aria-labelledby="alerts-heading">
      <Stack
        className="operations-panel-heading"
        direction={{ xs: "column", md: "row" }}
        spacing={2.5}
        useFlexGap
        sx={{
          alignItems: { xs: "stretch", md: "flex-start" },
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
        <div>
          <p className="eyebrow">OPERATIONS / ACTION QUEUE</p>
          <h3 id="alerts-heading">Margin &amp; stock alerts</h3>
          <p>
            Margin below {data?.alerts.rules.margin_below_percent ?? "—"}%, or stock cover at or below{" "}
            {data?.alerts.rules.stock_cover_at_or_below_days ?? "—"} days.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw aria-hidden="true" />
          {loading ? "Refreshing..." : "Refresh alerts"}
        </Button>
      </Stack>

      {loading && !data && <p className="data-message" role="status">Loading alerts...</p>}
      {error && <p className="data-error" role="alert">{error}</p>}
      {data && (
        <>
          <div className="alert-summary" aria-live="polite">
            <span><strong>{formatCount(data.alerts.summary.total)}</strong> active</span>
            <span><strong>{formatCount(data.alerts.summary.margin)}</strong> low margin</span>
            <span><strong>{formatCount(data.alerts.summary.stock_out)}</strong> stock-out risk</span>
            <span><strong>{formatCount(data.alerts.summary.high_severity)}</strong> high severity</span>
          </div>
          <div className="alert-filters" aria-label="Filter alerts">
            {([
              ["all", "All", data.alerts.summary.total],
              ["margin", "Low margin", data.alerts.summary.margin],
              ["stock_out", "Stock-out risk", data.alerts.summary.stock_out],
            ] as const).map(([value, label, count]) => (
              <Button key={value} type="button" size="sm"
                variant={filter === value ? "secondary" : "ghost"}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}>
                {label} ({formatCount(count)})
              </Button>
            ))}
          </div>
          <DataTable
            columns={columns}
            data={alerts}
            rowKey={(row) => row.id}
            exportFileName="tnm-operations-alerts.csv"
            emptyMessage="No alerts match this filter. Thresholds and exclusions still apply."
          />
          <p className="data-message">
            Excluded: {formatCount(data.alerts.exclusions.margin_without_revenue)} products without matched revenue;{" "}
            {formatCount(data.alerts.exclusions.stock_unassessable_records)} stock records without assessable sales cover;{" "}
            {formatCount(data.alerts.exclusions.stock_unknown_records)} records with unknown stock.
          </p>
        </>
      )}
      {!data && !loading && !error && <StateMessage variant="empty">No operations data is available.</StateMessage>}
    </section>
  );
}
