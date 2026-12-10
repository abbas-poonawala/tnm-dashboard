import MetricGrid from "../MetricGrid";
import MetricCard from "../MetricCard";
import SectionHeader from "../SectionHeader";
import { formatCount, formatCurrency, kpiChange } from "../../lib/format";
import { formatDateLabel } from "../../lib/dates";
import type { TrendsData } from "./useTrendsData";
import { formatAverage } from "./trendsData";

type TrendSummaryProps = {
  trends: TrendsData;
  marginTarget: number;
};

export default function TrendSummary({ trends, marginTarget }: TrendSummaryProps) {
  const { data, previousData, mode, ranges, currentSummary, previousSummary } = trends;
  if (!data || !currentSummary) return null;
  const previousLabel = mode === "mtd" ? "Previous MTD" : "Previous period";
  const currentRangeLabel = ranges.current.start_date && ranges.current.end_date
    ? `${formatDateLabel(ranges.current.start_date)}–${formatDateLabel(ranges.current.end_date)}`
    : "All available dates";
  const previousRangeLabel = ranges.previous?.start_date && ranges.previous.end_date
    ? `${formatDateLabel(ranges.previous.start_date)}–${formatDateLabel(ranges.previous.end_date)}`
    : null;

  return (
    <>
      <SectionHeader
        title={mode === "mtd" ? "Month-to-date summary" : "Selected-range summary"}
        description={`Current ${currentRangeLabel}${previousRangeLabel ? `, compared with ${previousRangeLabel}` : ""}.`}
      />
      <MetricGrid>
        <MetricCard
          label="Collected revenue"
          value={formatCurrency(currentSummary.collected_revenue)}
          detail={`${previousLabel}: ${formatCurrency(previousSummary?.collected_revenue)}`}
          {...kpiChange(currentSummary.collected_revenue, previousSummary?.collected_revenue)}
        />
        <MetricCard
          label="Bills"
          value={formatCount(currentSummary.bill_count)}
          detail={`${previousLabel}: ${formatCount(previousSummary?.bill_count)}`}
          {...kpiChange(currentSummary.bill_count, previousSummary?.bill_count)}
        />
        <MetricCard
          label="Average bill value"
          value={formatCurrency(currentSummary.average_bill_value)}
          detail={`${previousLabel}: ${formatCurrency(previousSummary?.average_bill_value)}`}
          {...kpiChange(currentSummary.average_bill_value, previousSummary?.average_bill_value)}
        />
        <MetricCard
          label="Items per bill"
          value={formatAverage(currentSummary.items_per_bill)}
          detail={`${previousLabel}: ${formatAverage(previousSummary?.items_per_bill)}`}
          {...kpiChange(currentSummary.items_per_bill, previousSummary?.items_per_bill)}
        />
      </MetricGrid>

      <details className="metrics-details">
        <summary>More {mode === "mtd" ? "month-to-date" : "selected-range"} metrics</summary>
        <MetricGrid>
          <MetricCard
            label="Units sold"
            value={formatCount(currentSummary.units_sold)}
            detail={`${previousLabel}: ${formatCount(previousSummary?.units_sold)}`}
            {...kpiChange(currentSummary.units_sold, previousSummary?.units_sold)}
          />
          <MetricCard
            label="Profit per bill"
            value={formatCurrency(currentSummary.profit_per_bill)}
            detail={`${previousLabel}: ${formatCurrency(previousSummary?.profit_per_bill)}`}
            {...kpiChange(currentSummary.profit_per_bill, previousSummary?.profit_per_bill)}
          />
          <MetricCard
            label="Gross margin"
            value={data.gross_margin_percent === null ? "—" : `${data.gross_margin_percent}%`}
            detail={`${previousLabel}: ${previousData?.gross_margin_percent === null || previousData?.gross_margin_percent === undefined ? "—" : `${previousData.gross_margin_percent}%`} · Target: ${marginTarget}%`}
            trend={data.gross_margin_percent === null ? "No matched product revenue" : Number(data.gross_margin_percent) >= marginTarget ? "At or above target" : "Below target"}
            trendDirection={data.gross_margin_percent === null ? "neutral" : Number(data.gross_margin_percent) >= marginTarget ? "up" : "down"}
          />
          <MetricCard
            label="Courier charges"
            value={formatCurrency(currentSummary.courier_charges)}
            detail={`${previousLabel}: ${formatCurrency(previousSummary?.courier_charges)}`}
            {...kpiChange(currentSummary.courier_charges, previousSummary?.courier_charges)}
          />
          <MetricCard
            label="GPay charges"
            value={formatCurrency(currentSummary.gpay_charges)}
            detail={`${previousLabel}: ${formatCurrency(previousSummary?.gpay_charges)}`}
            {...kpiChange(currentSummary.gpay_charges, previousSummary?.gpay_charges)}
          />
        </MetricGrid>
      </details>
    </>
  );
}
