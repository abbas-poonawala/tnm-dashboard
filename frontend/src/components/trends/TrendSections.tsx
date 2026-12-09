import { lazy, Suspense, useMemo } from "react";
import ChartSkeleton from "../charts/ChartSkeleton";
import DataTable, { type TableColumn } from "../DataTable";
import StateMessage from "../StateMessage";
import TrendSection from "./TrendSection";
import {
  paymentMixColumns,
  seriesColumns,
  type HeatmapRow,
} from "./trendsData";
import type { TrendsData } from "./useTrendsData";

const RevenueBillsChart = lazy(() => import("../charts/TrendCharts").then((module) => ({ default: module.RevenueBillsChart })));
const YearOverYearChart = lazy(() => import("../charts/YearOverYearChart"));
const SeasonalityChart = lazy(() => import("../charts/SeasonalityChart"));
const ChargesChart = lazy(() => import("../charts/TrendCharts").then((module) => ({ default: module.ChargesChart })));
const ProfitPerBillChart = lazy(() => import("../charts/TrendCharts").then((module) => ({ default: module.ProfitPerBillChart })));
const GrossMarginChart = lazy(() => import("../charts/TrendCharts").then((module) => ({ default: module.GrossMarginChart })));
const WeekdayChart = lazy(() => import("../charts/TrendCharts").then((module) => ({ default: module.WeekdayChart })));
const FestivalChart = lazy(() => import("../charts/TrendCharts").then((module) => ({ default: module.FestivalChart })));
const PaymentMixChart = lazy(() => import("../charts/TrendCharts").then((module) => ({ default: module.PaymentMixChart })));

export type TrendView = "sales" | "profit" | "patterns" | "payments";

type TrendSectionsProps = {
  trends: TrendsData;
  marginTarget: number;
  view: TrendView;
};

export default function TrendSections({ trends, marginTarget, view }: TrendSectionsProps) {
  const { data, chartData, periodLabel, mode } = trends;
  const hasSeasonality = chartData.seasonality.some((row) => row.years > 1);
  const heatmapColumns = useMemo<TableColumn<HeatmapRow>[]>(() => [
    { key: "weekday", label: "Day", sortable: false },
    ...Array.from({ length: 24 }, (_, hour) => ({
      key: String(hour),
      label: String(hour).padStart(2, "0"),
      align: "center" as const,
      sortable: false,
      render: (value: string | number, row: HeatmapRow) => {
        const count = Number(value);
        const intensity = count > 0 && chartData.maxHeatCount > 0
          ? Math.min(4, Math.ceil((count / chartData.maxHeatCount) * 4))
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
  ], [chartData.maxHeatCount]);

  if (!data) return null;

  return (
    <>
      {view === "sales" && (
        <>
          <TrendSection
            title={`Revenue and bills by ${periodLabel}`}
            description={mode === "mtd"
              ? "Month-to-date totals at each elapsed day."
              : `Collected revenue and bills by ${periodLabel} for the selected and preceding periods.`}
          >
            <Suspense fallback={<ChartSkeleton />}>
              <RevenueBillsChart rows={chartData.sales} periodLabel={periodLabel} excludedCount={0} />
            </Suspense>
            <DataTable
              columns={seriesColumns}
              data={chartData.sales}
              rowKey={(row) => `${row.comparison}-${row.period_start}`}
              emptyMessage="No sales periods in these date ranges."
            />
          </TrendSection>

          <TrendSection title="Year-over-year revenue" description="Collected revenue against the matching prior-year periods.">
            {chartData.yoy.length > 0 ? (
              <Suspense fallback={<ChartSkeleton />}>
                <YearOverYearChart rows={chartData.yoy} excludedCount={0} />
              </Suspense>
            ) : <StateMessage variant="empty">No year-over-year data is available for this range.</StateMessage>}
          </TrendSection>

          <TrendSection title="Courier and GPay charges" description={`Charges stacked with collected revenue by ${periodLabel}.`}>
            <Suspense fallback={<ChartSkeleton />}>
              <ChargesChart rows={chartData.sales} periodLabel={periodLabel} excludedCount={0} />
            </Suspense>
          </TrendSection>
        </>
      )}

      {view === "profit" && (
        <>
          <TrendSection title="Profit per bill" description={`Recorded item profit divided by bill count by ${periodLabel}.`}>
            <Suspense fallback={<ChartSkeleton />}>
              <ProfitPerBillChart rows={chartData.sales} periodLabel={periodLabel} excludedCount={0} />
            </Suspense>
          </TrendSection>

          <TrendSection title={`Gross margin by ${periodLabel}`} description={`Recorded profit as a share of matched revenue. Target: ${marginTarget}%.`}>
            <Suspense fallback={<ChartSkeleton />}>
              <GrossMarginChart rows={chartData.margin} target={marginTarget} periodLabel={periodLabel} excludedCount={0} />
            </Suspense>
          </TrendSection>
        </>
      )}

      {view === "patterns" && (
        <>
          {data.seasonality && (
            <TrendSection title="Seasonality" description="Average calendar-month revenue and bills across the years in the selected range.">
              {hasSeasonality ? (
                <Suspense fallback={<ChartSkeleton />}>
                  <SeasonalityChart rows={chartData.seasonality} excludedCount={0} />
                </Suspense>
              ) : <StateMessage variant="empty">Seasonality needs data from at least two years. Choose a longer range or all dates.</StateMessage>}
            </TrendSection>
          )}

          <TrendSection title="Bills by weekday" description="Bill totals grouped by weekday.">
            <Suspense fallback={<ChartSkeleton />}>
              <WeekdayChart rows={chartData.weekday} excludedCount={0} />
            </Suspense>
          </TrendSection>

          <TrendSection title="Festive peaks" description="Daily collected revenue with festive-period bands. Event shares can overlap.">
            {chartData.festival.length > 0 ? (
              <Suspense fallback={<ChartSkeleton />}>
                <FestivalChart rows={chartData.festival} festivals={data.festivals} excludedCount={0} />
              </Suspense>
            ) : <StateMessage variant="empty">No festival dates in this range.</StateMessage>}
          </TrendSection>

          <TrendSection title="Bills by weekday and hour">
            <div className="trends-heatmap">
              <DataTable columns={heatmapColumns} data={chartData.heatmap} rowKey={(row) => row.weekday} pagination={false} />
            </div>
          </TrendSection>
        </>
      )}

      {view === "payments" && (
        <TrendSection title="Payment mix" description="Revenue share by payment mode; smaller modes are grouped as Other.">
          {chartData.payment.length > 0 ? (
            <Suspense fallback={<ChartSkeleton />}>
              <PaymentMixChart rows={chartData.payment} excludedCount={0} />
            </Suspense>
          ) : <StateMessage variant="empty">No payment data in this date range.</StateMessage>}
          <DataTable
            columns={paymentMixColumns}
            data={data.payment_mix}
            rowKey={(row) => row.payment_mode}
            emptyMessage="No payment data in this date range."
          />
        </TrendSection>
      )}
    </>
  );
}
