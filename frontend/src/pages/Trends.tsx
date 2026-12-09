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
import { useApiResource } from "../hooks/useApiResource";
import {
  analyticsQualityWarnings,
  formatCount,
  formatCurrency,
  kpiChange,
} from "../lib/format";
import { formatDateLabel, getMonthToDateRanges } from "../lib/dates";
import { loadSettings } from "../lib/settings";
import {
  getTrends,
  type TrendsResponse,
} from "../services/api";

type TrendRow = Omit<
  TrendsResponse["series"][number],
  "collected_revenue" | "courier_charges" | "gpay_charges" | "profit_per_bill"
> & {
  collected_revenue: string | number;
  courier_charges: string | number;
  gpay_charges: string | number;
  profit_per_bill: string | number;
  period_label?: string;
  comparison?: string;
};
type PaymentMixRow = TrendsResponse["payment_mix"][number];
type HeatmapRow = { weekday: string; [hour: string]: string | number };

const seriesColumns: TableColumn<TrendRow>[] = [
  {
    key: "period_label",
    label: "Period",
    render: (value, row) => value ? String(value) : formatDateLabel(row.period_start, "numeric"),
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

function formatAverage(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "—";
}

function comparisonPeriodLabel(comparison: string, periodStart: string): string {
  return `${comparison === "Previous month MTD" ? "Previous" : "Current"} · ${formatDateLabel(periodStart)}`;
}

function summarizeTrends(data: TrendsResponse | null) {
  if (!data) return null;
  const billCount = data.series.reduce((sum, row) => sum + row.bill_count, 0);
  const revenue = data.series.reduce((sum, row) => sum + Number(row.collected_revenue), 0);
  const units = data.series.reduce((sum, row) => sum + Number(row.units_sold), 0);
  return {
    collected_revenue: revenue,
    bill_count: billCount,
    average_bill_value: billCount ? revenue / billCount : null,
    items_per_bill: billCount ? units / billCount : null,
    units_sold: units,
    profit_per_bill: data.profit_per_bill,
    gross_margin_percent: data.gross_margin_percent,
    courier_charges: data.courier_charges,
    gpay_charges: data.gpay_charges,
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

type PeriodChartRow = { period_start: string; period_label?: string };

function PeriodChart({ data, children, label, percent = false, counts = false }: {
  data: PeriodChartRow[];
  children: ReactNode;
  label: string;
  percent?: boolean;
  counts?: boolean;
}) {
  const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;
  const labelFor = (value: string, index: number) =>
    data[index]?.period_label ?? formatDateLabel(value);
  return (
    <div className="analytics-chart" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={data}>
          <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
          <XAxis
            dataKey="period_start"
            tickFormatter={(value, index) => labelFor(String(value), index)}
            tickLine={false}
            axisLine={false}
            interval={0}
            angle={-25}
            textAnchor="end"
            height={60}
          />
          <YAxis yAxisId="left" tickFormatter={percent ? (value: number) => `${value}%` : money} tickLine={false} axisLine={false} width={70} />
          {counts && <YAxis yAxisId="right" orientation="right" allowDecimals={false} tickLine={false} axisLine={false} width={45} />}
          <Tooltip
            labelFormatter={(value) => data.find((row) => row.period_start === value)?.period_label ?? formatDateLabel(String(value))}
            formatter={(value, name) => [percent ? `${Number(value).toFixed(2)}%` : name === "Bills" ? formatCount(Number(value)) : formatCurrency(Number(value)), name]}
          />
          {children}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function Trends() {
  const grain = "monthly";
  const monthRanges = useMemo(() => getMonthToDateRanges(), []);
  const [marginTarget, setMarginTarget] = useState(() => loadSettings().marginTarget);
  const currentKey = `${monthRanges.current.start_date}:${monthRanges.current.end_date}:${grain}`;
  const previousKey = `${monthRanges.previous.start_date}:${monthRanges.previous.end_date}:${grain}`;
  const fetchCurrent = useCallback(
    () => getTrends({ ...monthRanges.current, grain }),
    [grain, monthRanges]
  );
  const fetchPrevious = useCallback(
    () => getTrends({ ...monthRanges.previous, grain }),
    [grain, monthRanges]
  );
  const resource = useApiResource(`analytics-trends-current:${currentKey}`, fetchCurrent);
  const previousResource = useApiResource(`analytics-trends-previous:${previousKey}`, fetchPrevious);
  const data =
    resource.data?.grain === grain &&
    resource.data.date_range.start_date === monthRanges.current.start_date &&
    resource.data.date_range.end_date === monthRanges.current.end_date
      ? resource.data
      : null;
  const previousData =
    previousResource.data?.grain === grain &&
    previousResource.data.date_range.start_date === monthRanges.previous.start_date &&
    previousResource.data.date_range.end_date === monthRanges.previous.end_date
      ? previousResource.data
      : null;
  const currentSummary = summarizeTrends(data);
  const previousSummary = summarizeTrends(previousData);
  const warnings = data ? analyticsQualityWarnings(data.data_quality) : [];
  const chartData = useMemo(() => ({
    sales: [
      ...(previousData?.series ?? []).map((row) => ({ ...row, comparison: "Previous month MTD" })),
      ...(data?.series ?? []).map((row) => ({ ...row, comparison: "Current month MTD" })),
    ].map((row) => ({
      ...row,
      period_label: comparisonPeriodLabel(row.comparison, row.period_start),
      collected_revenue: Number(row.collected_revenue),
      courier_charges: Number(row.courier_charges),
      gpay_charges: Number(row.gpay_charges),
      profit_per_bill: Number(row.profit_per_bill),
    })),
    margin: [
      ...(previousData?.series ?? []).map((row) => ({ ...row, comparison: "Previous month MTD" })),
      ...(data?.series ?? []).map((row) => ({ ...row, comparison: "Current month MTD" })),
    ].map((row) => ({
      period_start: row.period_start,
      period_label: comparisonPeriodLabel(row.comparison, row.period_start),
      gross_margin_percent: row.gross_margin_percent === null ? null : Number(row.gross_margin_percent),
    })),
    weekday: (data?.weekday_totals ?? []).map((row) => ({ ...row, bill_count: Number(row.bill_count) })),
    festival: (data?.daily_revenue_series ?? []).map((row) => ({ ...row, period_label: row.period_start, collected_revenue: Number(row.collected_revenue) })),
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
  }), [data, previousData]);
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
          <p>Compare this month-to-date with the same elapsed stage last month.</p>
        </div>
      </div>

      <div className="analytics-filter-toolbar">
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

      {(resource.loading || previousResource.loading) && !data && (
        <StateMessage variant="loading">Loading monthly comparison...</StateMessage>
      )}
      {resource.error && (
        <StateMessage variant="error" title="Current-month trends could not be loaded.">
          {resource.error}
        </StateMessage>
      )}
      {previousResource.error && (
        <StateMessage variant="error" title="Previous-month comparison could not be loaded.">
          {previousResource.error}
        </StateMessage>
      )}

      {data && (
        <>
          <DataQualityNotice warnings={warnings} />

          <SectionHeader
            title="Month-to-date summary"
            description={`Current ${formatDateLabel(monthRanges.current.start_date)}–${formatDateLabel(monthRanges.current.end_date)}, compared with ${formatDateLabel(monthRanges.previous.start_date)}–${formatDateLabel(monthRanges.previous.end_date)}.`}
          />
          <div className="metrics-grid">
            <MetricCard
              label="Collected revenue"
              value={formatCurrency(currentSummary?.collected_revenue)}
              detail={`Previous MTD: ${formatCurrency(previousSummary?.collected_revenue)}`}
              {...kpiChange(currentSummary?.collected_revenue, previousSummary?.collected_revenue)}
            />
            <MetricCard
              label="Bills"
              value={formatCount(currentSummary?.bill_count)}
              detail={`Previous MTD: ${formatCount(previousSummary?.bill_count)}`}
              {...kpiChange(currentSummary?.bill_count, previousSummary?.bill_count)}
            />
            <MetricCard
              label="Average bill value"
              value={formatCurrency(currentSummary?.average_bill_value)}
              detail={`Previous MTD: ${formatCurrency(previousSummary?.average_bill_value)}`}
              {...kpiChange(currentSummary?.average_bill_value, previousSummary?.average_bill_value)}
            />
            <MetricCard
              label="Items per bill"
              value={formatAverage(currentSummary?.items_per_bill)}
              detail={`Previous MTD: ${formatAverage(previousSummary?.items_per_bill)}`}
              {...kpiChange(currentSummary?.items_per_bill, previousSummary?.items_per_bill)}
            />
            <MetricCard
              label="Units sold"
              value={formatCount(currentSummary?.units_sold)}
              detail={`Previous MTD: ${formatCount(previousSummary?.units_sold)}`}
              {...kpiChange(currentSummary?.units_sold, previousSummary?.units_sold)}
            />
            <MetricCard
              label="Profit per bill"
              value={formatCurrency(currentSummary?.profit_per_bill)}
              detail={`Previous MTD: ${formatCurrency(previousSummary?.profit_per_bill)}`}
              {...kpiChange(currentSummary?.profit_per_bill, previousSummary?.profit_per_bill)}
            />
            <MetricCard
              label="Gross margin"
              value={
                data.gross_margin_percent === null
                  ? "—"
                  : `${data.gross_margin_percent}%`
              }
              detail={`Previous MTD: ${previousSummary?.gross_margin_percent === null || previousSummary?.gross_margin_percent === undefined ? "—" : `${previousSummary.gross_margin_percent}%`} · Target: ${marginTarget}%`}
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
              value={formatCurrency(currentSummary?.courier_charges)}
              detail={`Previous MTD: ${formatCurrency(previousSummary?.courier_charges)}`}
              {...kpiChange(currentSummary?.courier_charges, previousSummary?.courier_charges)}
            />
            <MetricCard
              label="GPay charges"
              value={formatCurrency(currentSummary?.gpay_charges)}
              detail={`Previous MTD: ${formatCurrency(previousSummary?.gpay_charges)}`}
              {...kpiChange(currentSummary?.gpay_charges, previousSummary?.gpay_charges)}
            />
          </div>

          <TrendSection title="Revenue and bills by month" description="Month-to-date totals at each elapsed month stage." warnings={warnings}>
            <PeriodChart data={chartData.sales} label={`Revenue and bills by month across ${chartData.sales.length} periods.`} counts>
              <Line type="monotone" dataKey="collected_revenue" name="Collected revenue" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
              <Bar yAxisId="right" dataKey="bill_count" name="Bills" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
            </PeriodChart>
            <DataTable columns={seriesColumns} data={chartData.sales} rowKey={(row) => `${row.comparison}-${row.period_start}`} emptyMessage="No sales periods in these month-to-date ranges." />
          </TrendSection>

          <TrendSection title="Courier and GPay charges" description="Month-to-date charges stacked with collected revenue." warnings={warnings}>
            <PeriodChart data={chartData.sales} label={`Collected revenue, courier and GPay charges across ${chartData.sales.length} periods.`}>
              <Bar dataKey="collected_revenue" name="Collected revenue" stackId="charges" fill="var(--chart-1)" />
              <Bar dataKey="courier_charges" name="Courier charges" stackId="charges" fill="var(--chart-3)" />
              <Bar dataKey="gpay_charges" name="GPay charges" stackId="charges" fill="var(--chart-5)" radius={[4, 4, 0, 0]} />
            </PeriodChart>
          </TrendSection>

          <TrendSection title="Profit per bill" description="Month-to-date recorded item profit divided by bill count." warnings={warnings}>
            <PeriodChart data={chartData.sales} label={`Profit per bill by month across ${chartData.sales.length} periods.`}>
              <Bar dataKey="profit_per_bill" name="Profit per bill" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
            </PeriodChart>
          </TrendSection>

          <TrendSection title="Gross margin by month" description={`Month-to-date recorded profit as a share of matched revenue. Target: ${marginTarget}%.`} warnings={warnings}>
            <PeriodChart data={chartData.margin} label={`Gross margin by month across ${chartData.margin.length} periods. Target ${marginTarget}%.`} percent>
              <ReferenceArea y1={marginTarget} y2={marginTarget + 5} fill="var(--color-amber)" fillOpacity={0.15} ifOverflow="extendDomain" />
              <Line type="monotone" dataKey="gross_margin_percent" name="Gross margin" stroke="var(--chart-1)" strokeWidth={2} dot={false} connectNulls={false} />
            </PeriodChart>
          </TrendSection>

          <TrendSection title="Bills by weekday" description="Bill totals grouped by weekday." warnings={warnings}>
            <div className="analytics-chart" role="img" aria-label={`Bills by weekday across ${chartData.weekday.length} weekdays.`}>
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
              <PeriodChart data={chartData.festival} label={`Daily collected revenue across ${chartData.festival.length} days.`}>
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
              <div className="analytics-chart" role="img" aria-label={`Revenue share by payment mode across ${chartData.payment.length} groups.`}>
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
