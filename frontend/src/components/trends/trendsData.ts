import type { TableColumn } from "../DataTable";
import { formatCount, formatCurrency } from "../../lib/format";
import { formatDateLabel } from "../../lib/dates";
import type { DateRangeQuery, TrendGrain, TrendsResponse } from "../../services/api";
import type { SeasonalityRow } from "../charts/SeasonalityChart";
import type { YearOverYearRow } from "../charts/YearOverYearChart";
import type {
  FestivalTrendRow,
  MarginTrendRow,
  SalesTrendRow,
} from "../charts/TrendCharts";

export type TrendRow = SalesTrendRow;
export type TrendsMode = "selected" | "mtd";
export type PaymentMixRow = TrendsResponse["payment_mix"][number];
export type HeatmapRow = { weekday: string; [hour: string]: string | number };

export const trendPeriodLabels: Record<TrendGrain, string> = {
  daily: "day",
  weekly: "week",
  monthly: "month",
};

export function getTrendGrain(range: DateRangeQuery): TrendGrain {
  if (!range.start_date || !range.end_date) return "monthly";
  const start = Date.parse(`${range.start_date}T00:00:00Z`);
  const end = Date.parse(`${range.end_date}T00:00:00Z`);
  const days = Math.round((end - start) / 86_400_000) + 1;
  if (days <= 62) return "daily";
  if (days <= 366) return "weekly";
  return "monthly";
}

export const seriesColumns: TableColumn<TrendRow>[] = [
  { key: "comparison", label: "Comparison" },
  {
    key: "period_label",
    label: "Period",
    render: (value, row) => value ? String(value) : formatDateLabel(row.period_start, "numeric"),
  },
  { key: "bill_count", label: "Bills", align: "right", render: (value) => formatCount(value) },
  { key: "collected_revenue", label: "Collected revenue", align: "right", render: (value) => formatCurrency(value) },
  { key: "recorded_item_profit", label: "Recorded profit", align: "right", render: (value) => formatCurrency(value) },
];

export const paymentMixColumns: TableColumn<PaymentMixRow>[] = [
  { key: "payment_mode", label: "Payment mode" },
  { key: "bill_count", label: "Bills", align: "right", render: (value) => formatCount(value) },
  { key: "collected_revenue", label: "Collected revenue", align: "right", render: (value) => formatCurrency(value) },
];

export function formatAverage(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "—";
}

function comparisonLabel(mode: TrendsMode, previous: boolean): string {
  if (mode === "mtd") return previous ? "Previous month MTD" : "Current month MTD";
  return previous ? "Previous period" : "Selected period";
}

function comparisonPeriodLabel(comparison: string, periodStart: string): string {
  return `${comparison.startsWith("Previous") ? "Previous" : "Current"} · ${formatDateLabel(periodStart)}`;
}

export function summarizeTrends(data: TrendsResponse | null) {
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

export function buildTrendChartData(
  data: TrendsResponse | null,
  previousData: TrendsResponse | null,
  mode: TrendsMode
) {
  const previousComparison = comparisonLabel(mode, true);
  const currentComparison = comparisonLabel(mode, false);
  const sales: SalesTrendRow[] = [
    ...(previousData?.series ?? []).map((row) => ({ ...row, comparison: previousComparison })),
    ...(data?.series ?? []).map((row) => ({ ...row, comparison: currentComparison })),
  ].map((row) => ({
    ...row,
    period_label: comparisonPeriodLabel(row.comparison, row.period_start),
    collected_revenue: Number(row.collected_revenue),
    courier_charges: Number(row.courier_charges),
    gpay_charges: Number(row.gpay_charges),
    profit_per_bill: Number(row.profit_per_bill),
  }));
  const margin: MarginTrendRow[] = [
    ...(previousData?.series ?? []).map((row) => ({ ...row, comparison: previousComparison })),
    ...(data?.series ?? []).map((row) => ({ ...row, comparison: currentComparison })),
  ].map((row) => ({
    period_start: row.period_start,
    period_label: comparisonPeriodLabel(row.comparison, row.period_start),
    gross_margin_percent: row.gross_margin_percent === null ? null : Number(row.gross_margin_percent),
  }));
  const yoy: YearOverYearRow[] = (data?.yoy_series ?? []).map((row) => ({
    period_start: row.period_start,
    previous_year_period_start: row.previous_year_period_start,
    collected_revenue: Number(row.collected_revenue),
    previous_year_collected_revenue: Number(row.previous_year_collected_revenue),
  }));
  const seasonality: SeasonalityRow[] = (data?.seasonality ?? []).map((row) => ({
    ...row,
    average_collected_revenue: Number(row.average_collected_revenue),
    average_bill_count: Number(row.average_bill_count),
  }));
  const weekday = (data?.weekday_totals ?? []).map((row) => ({ ...row, bill_count: Number(row.bill_count) }));
  const festival: FestivalTrendRow[] = (data?.daily_revenue_series ?? []).map((row) => ({
    ...row,
    period_label: row.period_start,
    collected_revenue: Number(row.collected_revenue),
  }));
  const payment = (() => {
    const rows = [...(data?.payment_mix ?? [])].sort((a, b) => Number(b.collected_revenue) - Number(a.collected_revenue));
    const top = rows.slice(0, 4).map((row) => ({ name: row.payment_mode, value: Number(row.collected_revenue) }));
    const other = rows.slice(4).reduce((sum, row) => sum + Number(row.collected_revenue), 0);
    return other ? [...top, { name: "Other", value: other }] : top;
  })();
  const maxHeatCount = Math.max(0, ...(data?.weekday_hour_heatmap.flatMap((row) => row.hours) ?? []));
  const heatmap: HeatmapRow[] = (data?.weekday_hour_heatmap ?? []).map(({ weekday, hours }) => {
    const row: HeatmapRow = { weekday };
    hours.forEach((count, hour) => { row[String(hour)] = count; });
    return row;
  });

  return { sales, margin, yoy, seasonality, weekday, festival, payment, maxHeatCount, heatmap };
}

export type TrendChartData = ReturnType<typeof buildTrendChartData>;
