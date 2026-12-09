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
  const { data, previousData, monthRanges, currentSummary, previousSummary } = trends;
  if (!data || !currentSummary) return null;

  return (
    <>
      <SectionHeader
        title="Month-to-date summary"
        description={`Current ${formatDateLabel(monthRanges.current.start_date)}–${formatDateLabel(monthRanges.current.end_date)}, compared with ${formatDateLabel(monthRanges.previous.start_date)}–${formatDateLabel(monthRanges.previous.end_date)}.`}
      />
      <div className="metrics-grid">
        <MetricCard
          label="Collected revenue"
          value={formatCurrency(currentSummary.collected_revenue)}
          detail={`Previous MTD: ${formatCurrency(previousSummary?.collected_revenue)}`}
          {...kpiChange(currentSummary.collected_revenue, previousSummary?.collected_revenue)}
        />
        <MetricCard
          label="Bills"
          value={formatCount(currentSummary.bill_count)}
          detail={`Previous MTD: ${formatCount(previousSummary?.bill_count)}`}
          {...kpiChange(currentSummary.bill_count, previousSummary?.bill_count)}
        />
        <MetricCard
          label="Average bill value"
          value={formatCurrency(currentSummary.average_bill_value)}
          detail={`Previous MTD: ${formatCurrency(previousSummary?.average_bill_value)}`}
          {...kpiChange(currentSummary.average_bill_value, previousSummary?.average_bill_value)}
        />
        <MetricCard
          label="Items per bill"
          value={formatAverage(currentSummary.items_per_bill)}
          detail={`Previous MTD: ${formatAverage(previousSummary?.items_per_bill)}`}
          {...kpiChange(currentSummary.items_per_bill, previousSummary?.items_per_bill)}
        />
      </div>

      <details className="metrics-details">
        <summary>More month-to-date metrics</summary>
        <div className="metrics-grid">
          <MetricCard
            label="Units sold"
            value={formatCount(currentSummary.units_sold)}
            detail={`Previous MTD: ${formatCount(previousSummary?.units_sold)}`}
            {...kpiChange(currentSummary.units_sold, previousSummary?.units_sold)}
          />
          <MetricCard
            label="Profit per bill"
            value={formatCurrency(currentSummary.profit_per_bill)}
            detail={`Previous MTD: ${formatCurrency(previousSummary?.profit_per_bill)}`}
            {...kpiChange(currentSummary.profit_per_bill, previousSummary?.profit_per_bill)}
          />
          <MetricCard
            label="Gross margin"
            value={data.gross_margin_percent === null ? "—" : `${data.gross_margin_percent}%`}
            detail={`Previous MTD: ${previousData?.gross_margin_percent === null || previousData?.gross_margin_percent === undefined ? "—" : `${previousData.gross_margin_percent}%`} · Target: ${marginTarget}%`}
            trend={data.gross_margin_percent === null ? "No matched product revenue" : Number(data.gross_margin_percent) >= marginTarget ? "At or above target" : "Below target"}
            trendDirection={data.gross_margin_percent === null ? "neutral" : Number(data.gross_margin_percent) >= marginTarget ? "up" : "down"}
          />
          <MetricCard
            label="Courier charges"
            value={formatCurrency(currentSummary.courier_charges)}
            detail={`Previous MTD: ${formatCurrency(previousSummary?.courier_charges)}`}
            {...kpiChange(currentSummary.courier_charges, previousSummary?.courier_charges)}
          />
          <MetricCard
            label="GPay charges"
            value={formatCurrency(currentSummary.gpay_charges)}
            detail={`Previous MTD: ${formatCurrency(previousSummary?.gpay_charges)}`}
            {...kpiChange(currentSummary.gpay_charges, previousSummary?.gpay_charges)}
          />
        </div>
      </details>
    </>
  );
}
