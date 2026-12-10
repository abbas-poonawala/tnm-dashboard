import MetricGrid from "../MetricGrid";
import { lazy, Suspense } from "react";
import ChartSkeleton from "../charts/ChartSkeleton";
import MetricCard from "../MetricCard";
import {
  DiscountLeakageChart,
  ProfitMarginTrendChart,
  ProfitWaterfallChart,
} from "../charts/ProfitabilityCharts";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { formatCount, formatCurrency, formatItemShade } from "../../lib/format";
import type { ProfitabilityAnalytics } from "../../services/api";

const RankedBarChart = lazy(() => import("../charts/RankedBarChart"));

export default function ProfitabilityInsights({ result }: { result: ProfitabilityAnalytics }) {
  const paretoRows = result.margin_pareto.products.slice(0, 20).map((row) => ({
    name: formatItemShade(row.item, row.shade),
    value: Number(row.recorded_item_profit),
    cumulative: row.cumulative_profit_percent === null ? null : Number(row.cumulative_profit_percent),
  }));

  return (
    <>
      <p className="data-message">
        Net profit is not shown because full overheads are not recorded. The waterfall stops at
        profit after courier and GPay charges. Gross profit variance against recorded item profit: {formatCurrency(result.waterfall.gross_profit_variance)}.
      </p>

      <section className="overview-table-section">
        <SectionHeader
          title="Profit waterfall"
          description="Recorded bill revenue to implied cost of goods, gross profit, charges, and profit after charges"
        />
        {result.waterfall.bill_count > 0 ? (
          <ProfitWaterfallChart waterfall={result.waterfall} />
        ) : (
          <StateMessage variant="empty">No complete bills are available for the waterfall.</StateMessage>
        )}
      </section>

      <section className="overview-table-section">
        <SectionHeader
          title="Margin trend"
          description={`${result.margin_trend.grain} product revenue, gross profit, and margin`}
        />
        {result.margin_trend.series.length > 0 ? (
          <ProfitMarginTrendChart trend={result.margin_trend} />
        ) : (
          <StateMessage variant="empty">No margin trend is available for this date range.</StateMessage>
        )}
      </section>

      <section className="overview-table-section">
        <SectionHeader
          title="Discount leakage"
          description={`${formatCount(result.discount_leakage.matched_line_count)} matched lines compared with current cash or GPay list prices`}
        />
        <MetricGrid>
          <MetricCard label="List value" value={formatCurrency(result.discount_leakage.expected_revenue)} detail="Current Profit sheet reference" />
          <MetricCard label="Sold value" value={formatCurrency(result.discount_leakage.sold_revenue)} detail="Recorded BillItems.Total" />
          <MetricCard label="Discount leakage" value={formatCurrency(result.discount_leakage.discount_leakage)} detail={result.discount_leakage.leakage_percent === null ? "No comparable list value" : `${Number(result.discount_leakage.leakage_percent).toFixed(2)}% of list value`} />
          <MetricCard label="Premium revenue" value={formatCurrency(result.discount_leakage.premium_revenue)} detail="Sold above the current list price" />
        </MetricGrid>
        {result.discount_leakage.products.length > 0 ? (
          <DiscountLeakageChart leakage={result.discount_leakage} />
        ) : (
          <StateMessage variant="empty">No sold lines have a comparable current list price.</StateMessage>
        )}
      </section>

      <section className="overview-table-section">
        <SectionHeader
          title="Margin Pareto"
          description={`${formatCount(result.margin_pareto.product_count)} products ranked by recorded item profit`}
        />
        {paretoRows.length > 0 ? (
          <Suspense fallback={<ChartSkeleton />}>
            <RankedBarChart
              rows={paretoRows}
              height={380}
              showCumulative
              valueLabel="Recorded profit"
              excludedCount={result.margin_pareto.product_count - paretoRows.length}
            />
          </Suspense>
        ) : (
          <StateMessage variant="empty">No product profit is available for this date range.</StateMessage>
        )}
      </section>
    </>
  );
}
