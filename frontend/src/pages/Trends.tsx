import { useCallback, useMemo, useState } from "react";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useApiResource } from "../hooks/useApiResource";
import {
  analyticsQualityWarnings,
  formatCount,
  formatCurrency,
} from "../lib/format";
import {
  getTrends,
  type TrendGrain,
  type TrendMetricChange,
  type TrendsResponse,
} from "../services/api";

type TrendRow = TrendsResponse["series"][number];
type PaymentMixRow = TrendsResponse["payment_mix"][number];
type HeatmapRow = { weekday: string; [hour: string]: string | number };

function isTrendGrain(value: string): value is TrendGrain {
  return value === "daily" || value === "weekly" || value === "monthly";
}

const seriesColumns: TableColumn<TrendRow>[] = [
  {
    key: "period_start",
    label: "Period",
    render: (value) =>
      new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
  },
  {
    key: "bill_count",
    label: "Bills",
    align: "right",
    render: (value) => formatCount(value),
  },
  {
    key: "collected_revenue",
    label: "Collected revenue",
    align: "right",
    render: (value) => formatCurrency(value),
  },
  {
    key: "recorded_item_profit",
    label: "Recorded profit",
    align: "right",
    render: (value) => formatCurrency(value),
  },
];

const paymentMixColumns: TableColumn<PaymentMixRow>[] = [
  { key: "payment_mode", label: "Payment mode" },
  {
    key: "bill_count",
    label: "Bills",
    align: "right",
    render: (value) => formatCount(value),
  },
  {
    key: "collected_revenue",
    label: "Collected revenue",
    align: "right",
    render: (value) => formatCurrency(value),
  },
];

function formatAverage(value: string | undefined): string {
  if (value === undefined) return "—";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "—";
}

function trendProps(change: TrendMetricChange) {
  if (change.change === null) {
    return {
      trend: "No previous complete period",
      trendDirection: "neutral" as const,
    };
  }
  const amount = Number(change.change);
  return {
    trend:
      change.percent === null
        ? `${change.change} change`
        : `${change.percent}% vs previous`,
    trendDirection:
      amount > 0 ? ("up" as const) : amount < 0 ? ("down" as const) : ("neutral" as const),
  };
}

export default function Trends() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const [grain, setGrain] = useState<TrendGrain>("daily");
  const fetchTrends = useCallback(
    () => getTrends({ ...range, grain }),
    [grain, range]
  );
  const resource = useApiResource(
    `analytics-trends:${rangeKey}:${grain}`,
    fetchTrends
  );
  const data =
    resource.data?.grain === grain &&
    resource.data.date_range.start_date === (range.start_date ?? null) &&
    resource.data.date_range.end_date === (range.end_date ?? null)
      ? resource.data
      : null;
  const latest = data?.latest_complete_period
    ? data.series.find(
        (row) => row.period_start === data.latest_complete_period
      )
    : undefined;
  const maxHeatCount = Math.max(
    0,
    ...(data?.weekday_hour_heatmap.flatMap((row) => row.hours) ?? [])
  );
  const heatmapRows = useMemo(
    () =>
      (data?.weekday_hour_heatmap ?? []).map(({ weekday, hours }) => {
        const row: HeatmapRow = { weekday };
        hours.forEach((count, hour) => {
          row[String(hour)] = count;
        });
        return row;
      }),
    [data]
  );
  const heatmapColumns: TableColumn<HeatmapRow>[] = [
    { key: "weekday", label: "Day", sortable: false },
    ...Array.from({ length: 24 }, (_, hour) => ({
      key: String(hour),
      label: String(hour).padStart(2, "0"),
      align: "center" as const,
      sortable: false,
      render: (value: string | number, row: HeatmapRow) => {
        const count = Number(value);
        const intensity =
          count > 0 && maxHeatCount > 0
            ? Math.min(4, Math.ceil((count / maxHeatCount) * 4))
            : 0;
        return (
          <span
            className={`trends-heatmap-cell${intensity ? ` trends-heatmap-cell--${intensity}` : ""}`}
            aria-label={`${row.weekday}, ${String(hour).padStart(2, "0")}:00: ${count} bills`}
            title={`${count} bills`}
          >
            {count}
          </span>
        );
      },
    })),
  ];

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">BUSINESS PERFORMANCE</p>
          <h2>Trends</h2>
          <p>Track sales, customer payment mix, and busy shopping hours.</p>
        </div>
      </div>

      <div className="analytics-filter-toolbar">
        <label>
          Period
          <select
            value={grain}
            onChange={(event) => {
              const value = event.target.value;
              if (isTrendGrain(value)) setGrain(value);
            }}
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
      </div>

      {resource.loading && !data && (
        <p className="data-message" role="status">
          Loading trends...
        </p>
      )}
      {resource.error && (
        <div className="data-error" role="alert">
          <p>Trends could not be loaded.</p>
          <p>{resource.error}</p>
        </div>
      )}

      {data && (
        <>
          <DataQualityNotice
            warnings={analyticsQualityWarnings(data.data_quality)}
          />

          <SectionHeader
            title="Period summary"
            description="Latest complete period, compared with the one before."
          />
          <div className="metrics-grid">
            <MetricCard
              label="Collected revenue"
              value={formatCurrency(latest?.collected_revenue)}
              {...trendProps(data.period_change.collected_revenue)}
            />
            <MetricCard
              label="Bills"
              value={formatCount(latest?.bill_count)}
              {...trendProps(data.period_change.bill_count)}
            />
            <MetricCard
              label="Average bill value"
              value={formatCurrency(latest?.average_bill_value)}
              {...trendProps(data.period_change.average_bill_value)}
            />
            <MetricCard
              label="Items per bill"
              value={formatAverage(latest?.items_per_bill)}
              {...trendProps(data.period_change.items_per_bill)}
            />
          </div>

          <section className="overview-table-section">
            <SectionHeader title="Sales by period" />
            <DataTable
              columns={seriesColumns}
              data={data.series}
              rowKey={(row) => row.period_start}
              emptyMessage="No sales periods in this date range."
            />
          </section>

          <section className="overview-table-section">
            <SectionHeader
              title="Bills by weekday and hour"
              description="Bill counts by the time recorded on each bill."
            />
            <div className="trends-heatmap">
              <DataTable
                columns={heatmapColumns}
                data={heatmapRows}
                rowKey={(row) => row.weekday}
                pagination={false}
              />
            </div>
          </section>

          <section className="overview-table-section">
            <SectionHeader title="Payment mix" />
            <DataTable
              columns={paymentMixColumns}
              data={data.payment_mix}
              rowKey={(row) => row.payment_mode}
              emptyMessage="No payment data in this date range."
            />
          </section>
        </>
      )}
    </div>
  );
}
