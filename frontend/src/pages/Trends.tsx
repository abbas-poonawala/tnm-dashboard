import { useCallback, useMemo, useState, type ReactNode } from "react";
import StateMessage from "../components/StateMessage";
import {
  Bar,
  BarChart,
  ComposedChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
import { formatDateLabel } from "../lib/dates";
import { loadSettings } from "../lib/settings";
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
    render: (value) => formatDateLabel(String(value), "numeric"),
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

type QualityWarnings = ReturnType<typeof analyticsQualityWarnings>;

function TrendSection({ title, description, warnings, children }: {
  title: string;
  description?: string;
  warnings: QualityWarnings;
  children: ReactNode;
}) {
  return (
    <section className="overview-table-section">
      <SectionHeader title={title} description={description} />
      <DataQualityNotice warnings={warnings} />
      {children}
    </section>
  );
}

function PeriodChart({ data, children, percent = false, counts = false }: {
  data: object[];
  children: ReactNode;
  percent?: boolean;
  counts?: boolean;
}) {
  const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;
  return (
    <div className="analytics-chart">
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={data}>
          <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
          <XAxis dataKey="period_start" tickFormatter={(value) => formatDateLabel(String(value))} tickLine={false} axisLine={false} />
          <YAxis yAxisId="left" tickFormatter={percent ? (value: number) => `${value}%` : money} tickLine={false} axisLine={false} width={70} />
          {counts && <YAxis yAxisId="right" orientation="right" allowDecimals={false} tickLine={false} axisLine={false} width={45} />}
          <Tooltip labelFormatter={(value) => formatDateLabel(String(value))} formatter={(value, name) => [percent ? `${Number(value).toFixed(2)}%` : name === "Bills" ? formatCount(Number(value)) : formatCurrency(Number(value)), name]} />
          {children}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function Trends() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const [grain, setGrain] = useState<TrendGrain>("daily");
  const [marginTarget, setMarginTarget] = useState(() => loadSettings().marginTarget);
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
  const warnings = data ? analyticsQualityWarnings(data.data_quality) : [];
  const chartData = useMemo(() => ({
    sales: (data?.series ?? []).map((row) => ({
      ...row,
      collected_revenue: Number(row.collected_revenue),
      courier_charges: Number(row.courier_charges),
      gpay_charges: Number(row.gpay_charges),
      profit_per_bill: Number(row.profit_per_bill),
    })),
    yoy: (data?.yoy_series ?? []).map((row) => ({ ...row, current: Number(row.collected_revenue), previous: Number(row.previous_year_collected_revenue) })),
    margin: (data?.series ?? []).map((row) => ({ period_start: row.period_start, gross_margin_percent: row.gross_margin_percent === null ? null : Number(row.gross_margin_percent) })),
    seasonality: (data?.seasonality ?? []).map((row) => ({ ...row, average_collected_revenue: Number(row.average_collected_revenue) })),
    weekday: (data?.weekday_totals ?? []).map((row) => ({ ...row, bill_count: Number(row.bill_count) })),
    festival: (data?.daily_revenue_series ?? []).map((row) => ({ ...row, collected_revenue: Number(row.collected_revenue) })),
    payment: (() => {
      const rows = [...(data?.payment_mix ?? [])].sort((a, b) => Number(b.collected_revenue) - Number(a.collected_revenue));
      const top = rows.slice(0, 4).map((row) => ({ name: row.payment_mode, value: Number(row.collected_revenue) }));
      const other = rows.slice(4).reduce((sum, row) => sum + Number(row.collected_revenue), 0);
      return other ? [...top, { name: "Other", value: other }] : top;
    })(),
    maxHeatCount: Math.max(0, ...(data?.weekday_hour_heatmap.flatMap((row) => row.hours) ?? [])),
    heatmap: (data?.weekday_hour_heatmap ?? []).map(({ weekday, hours }) => {
      const row: HeatmapRow = { weekday };
      hours.forEach((count, hour) => { row[String(hour)] = count; });
      return row;
    }),
  }), [data]);
  const heatmapColumns: TableColumn<HeatmapRow>[] = [
    { key: "weekday", label: "Day", sortable: false },
    ...Array.from({ length: 24 }, (_, hour) => ({
      key: String(hour),
      label: String(hour).padStart(2, "0"),
      align: "center" as const,
      sortable: false,
      render: (value: string | number, row: HeatmapRow) => {
        const count = Number(value);
        const intensity = count > 0 && chartData.maxHeatCount > 0 ? Math.min(4, Math.ceil((count / chartData.maxHeatCount) * 4)) : 0;
        return <span className={`trends-heatmap-cell${intensity ? ` trends-heatmap-cell--${intensity}` : ""}`} aria-label={`${row.weekday}, ${String(hour).padStart(2, "0")}:00: ${count} bills`} title={`${count} bills`}>{count}</span>;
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
        <label>
          Gross margin target (%)
          <input
            type="number"
            min="0"
            max="100"
            step="0.5"
            value={marginTarget}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (Number.isFinite(value) && value >= 0 && value <= 100) {
                setMarginTarget(value);
              }
            }}
          />
        </label>
      </div>

      {resource.loading && !data && (
        <StateMessage variant="loading">Loading trends...</StateMessage>
      )}
      {resource.error && (
        <StateMessage variant="error" title="Trends could not be loaded.">
          {resource.error}
        </StateMessage>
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
            <MetricCard
              label="Units sold"
              value={formatCount(latest?.units_sold)}
              {...trendProps(data.period_change.units_sold)}
            />
            <MetricCard
              label="Profit per bill"
              value={formatCurrency(data.profit_per_bill)}
            />
            <MetricCard
              label="Gross margin"
              value={
                data.gross_margin_percent === null
                  ? "—"
                  : `${data.gross_margin_percent}%`
              }
              detail={`Target: ${marginTarget}%`}
              trend={
                data.gross_margin_percent === null
                  ? "No matched product revenue"
                  : Number(data.gross_margin_percent) >= marginTarget
                    ? "At or above target"
                    : "Below target"
              }
              trendDirection={
                data.gross_margin_percent === null
                  ? "neutral"
                  : Number(data.gross_margin_percent) >= marginTarget
                    ? "up"
                    : "down"
              }
            />
            <MetricCard
              label="Courier charges"
              value={formatCurrency(data.courier_charges)}
            />
            <MetricCard
              label="GPay charges"
              value={formatCurrency(data.gpay_charges)}
            />
          </div>

          <TrendSection title="Revenue and bills by period" warnings={warnings}>
            <PeriodChart data={chartData.sales} counts>
              <Line type="monotone" dataKey="collected_revenue" name="Collected revenue" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
              <Bar yAxisId="right" dataKey="bill_count" name="Bills" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
            </PeriodChart>
            <DataTable columns={seriesColumns} data={data.series} rowKey={(row) => row.period_start} emptyMessage="No sales periods in this date range." />
          </TrendSection>

          <TrendSection title="Year over year" description="Collected revenue: selected period vs the same period last year." warnings={warnings}>
            <PeriodChart data={chartData.yoy}>
              <Line type="monotone" dataKey="current" name="Selected year" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="previous" name="Previous year" stroke="var(--chart-3)" strokeWidth={2} dot={false} />
            </PeriodChart>
          </TrendSection>

          <TrendSection title="Courier and GPay charges" description="Charges stacked with collected revenue by period." warnings={warnings}>
            <PeriodChart data={chartData.sales}>
              <Bar dataKey="collected_revenue" name="Collected revenue" stackId="charges" fill="var(--chart-1)" />
              <Bar dataKey="courier_charges" name="Courier charges" stackId="charges" fill="var(--chart-3)" />
              <Bar dataKey="gpay_charges" name="GPay charges" stackId="charges" fill="var(--chart-5)" radius={[4, 4, 0, 0]} />
            </PeriodChart>
          </TrendSection>

          <TrendSection title="Profit per bill" description="Recorded item profit divided by bill count." warnings={warnings}>
            <PeriodChart data={chartData.sales}>
              <Bar dataKey="profit_per_bill" name="Profit per bill" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
            </PeriodChart>
          </TrendSection>

          <TrendSection title="Gross margin by period" description={`Recorded profit as a share of matched revenue. Target: ${marginTarget}%.`} warnings={warnings}>
            <PeriodChart data={chartData.margin} percent>
              <ReferenceArea y1={marginTarget} y2={marginTarget + 5} fill="var(--color-amber)" fillOpacity={0.15} ifOverflow="extendDomain" />
              <Line type="monotone" dataKey="gross_margin_percent" name="Gross margin" stroke="var(--chart-1)" strokeWidth={2} dot={false} connectNulls={false} />
            </PeriodChart>
          </TrendSection>

          {data.seasonality && (
            <TrendSection title="Monthly seasonality" description="Average collected revenue by month across the selected years." warnings={warnings}>
              <div className="analytics-chart">
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={chartData.seasonality}>
                    <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
                    <XAxis dataKey="month_name" tickLine={false} axisLine={false} />
                    <YAxis tickFormatter={(value: number) => `₹${value.toLocaleString("en-IN")}`} tickLine={false} axisLine={false} width={86} />
                    <Tooltip formatter={(value) => [formatCurrency(Number(value))]} />
                    <Bar dataKey="average_collected_revenue" name="Average collected revenue" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </TrendSection>
          )}

          <TrendSection title="Bills by weekday" description="Bill totals grouped by weekday." warnings={warnings}>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData.weekday}>
                  <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="weekday" tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(value) => [formatCount(Number(value))]} />
                  <Bar dataKey="bill_count" name="Bills" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </TrendSection>

          <TrendSection title="Festive peaks" description="Daily collected revenue with festive-period bands. Event shares can overlap." warnings={warnings}>
            {chartData.festival.length > 0 ? (
              <PeriodChart data={chartData.festival}>
                {data.festivals.map((event) => <ReferenceArea key={`${event.name}-${event.start}`} x1={event.start} x2={event.end} fill="var(--color-amber)" fillOpacity={0.15} ifOverflow="extendDomain" />)}
                <Line type="monotone" dataKey="collected_revenue" name="Collected revenue" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
              </PeriodChart>
            ) : <StateMessage variant="empty">No festival dates in this range.</StateMessage>}
          </TrendSection>

          <TrendSection title="Bills by weekday and hour" warnings={warnings}>
            <div className="trends-heatmap">
              <DataTable columns={heatmapColumns} data={chartData.heatmap} rowKey={(row) => row.weekday} pagination={false} />
            </div>
          </TrendSection>

          <TrendSection title="Payment mix" description="Revenue share by payment mode; smaller modes are grouped as Other." warnings={warnings}>
            {chartData.payment.length > 0 ? (
              <div className="analytics-chart">
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={chartData.payment} dataKey="value" nameKey="name" innerRadius={70} outerRadius={110} label>
                      {chartData.payment.map((entry, index) => <Cell key={entry.name} fill={["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--color-muted)"][index]} />)}
                    </Pie>
                    <Tooltip formatter={(value) => [formatCurrency(Number(value))]} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : <StateMessage variant="empty">No payment data in this date range.</StateMessage>}
            <DataTable columns={paymentMixColumns} data={data.payment_mix} rowKey={(row) => row.payment_mode} emptyMessage="No payment data in this date range." />
          </TrendSection>
        </>
      )}
    </div>
  );
}
