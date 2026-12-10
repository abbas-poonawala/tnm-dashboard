import MetricGrid from "../MetricGrid";
import MetricCard from "../MetricCard";
import { formatCount, formatCurrency, kpiChange } from "../../lib/format";
import type { OverviewAnalytics, Product } from "../../services/api";

type OverviewMetricsProps = {
  overview: OverviewAnalytics;
  previousOverview: OverviewAnalytics | null;
  products: Product[];
  catalogueLoading: boolean;
  restockingTotal: number | undefined;
  restockingLoading: boolean;
};

export default function OverviewMetrics({
  overview,
  previousOverview,
  products,
  catalogueLoading,
  restockingTotal,
  restockingLoading,
}: OverviewMetricsProps) {
  const metrics = overview.metrics;
  const previous = previousOverview?.metrics;

  return (
    <MetricGrid>
      <MetricCard
        label="Collected revenue"
        value={formatCurrency(metrics.collected_revenue)}
        detail="Bills.Final Total"
        {...kpiChange(metrics.collected_revenue, previous?.collected_revenue)}
      />
      <MetricCard
        label="Matched product revenue"
        value={formatCurrency(metrics.matched_product_revenue)}
        detail="Recorded BillItems.Total"
        {...kpiChange(metrics.matched_product_revenue, previous?.matched_product_revenue)}
      />
      <MetricCard
        label="Recorded item profit"
        value={formatCurrency(metrics.recorded_item_profit)}
        detail="BillItems.Profit; historical values"
        {...kpiChange(metrics.recorded_item_profit, previous?.recorded_item_profit)}
      />
      <MetricCard
        label="Bills"
        value={formatCount(metrics.bill_count)}
        detail="Within selected date range"
        {...kpiChange(metrics.bill_count, previous?.bill_count)}
      />
      <MetricCard
        label="Average collected bill"
        value={formatCurrency(metrics.average_collected_bill_value)}
        detail="Collected revenue per bill"
        {...kpiChange(metrics.average_collected_bill_value, previous?.average_collected_bill_value)}
      />
      <MetricCard
        label="Units sold"
        value={formatCount(metrics.units_sold)}
        detail="Matched BillItems.Qty"
        {...kpiChange(metrics.units_sold, previous?.units_sold)}
      />
      <MetricCard
        label="Items per bill"
        value={Number(metrics.items_per_bill).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        detail="Matched units divided by bills"
        {...kpiChange(metrics.items_per_bill, previous?.items_per_bill)}
      />
      <MetricCard
        label="Product records"
        value={catalogueLoading ? "—" : formatCount(products.length)}
        detail="Registered Hooks catalogue"
      />
      <MetricCard
        label="Stock alerts"
        value={restockingLoading ? "—" : formatCount(restockingTotal)}
        detail="Products with an Alerts value"
      />
    </MetricGrid>
  );
}
