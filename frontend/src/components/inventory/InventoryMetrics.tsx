import MetricGrid from "../MetricGrid";
import MetricCard from "../MetricCard";
import { formatCount, formatCurrency } from "../../lib/format";
import type { CatalogValuationSummary, Product } from "../../services/api";
import type { InventoryData } from "./useInventoryData";

type InventoryMetricsProps = {
  products: Product[];
  valuation: CatalogValuationSummary | undefined;
  loading: boolean;
  inventory: InventoryData;
};

export default function InventoryMetrics({
  products,
  valuation,
  loading,
  inventory,
}: InventoryMetricsProps) {
  const metrics = inventory.metrics.data;
  const turnover = metrics?.summary.stock_turnover;

  return (
    <MetricGrid>
      <MetricCard
        label="Catalogue records"
        value={loading ? "—" : formatCount(products.length)}
        detail="Registered Hooks catalogue"
      />
      <MetricCard
        label="Total Hook stock"
        value={loading ? "—" : formatCount(valuation?.hook_stock_units ?? null)}
        detail="Combined available Hook stock"
      />
      <MetricCard
        label="Known total stock units"
        value={loading ? "—" : formatCount(valuation?.known_total_stock_units ?? null)}
        detail={`${valuation?.unknown_stock_records ?? 0} records unavailable because packet stock exists without a packet size`}
      />
      <MetricCard
        label="Known stock value at cost"
        value={loading ? "—" : formatCurrency(valuation?.known_stock_value_at_cost ?? null)}
        detail={`${valuation?.unvalued_stock_records ?? 0} records lack complete stock or cost data`}
      />
      <MetricCard
        label="Known cash retail value"
        value={loading ? "—" : formatCurrency(valuation?.known_stock_value_at_cash_retail ?? null)}
        detail={`${valuation?.cash_retail_unvalued_records ?? 0} records lack complete cash pricing`}
      />
      <MetricCard
        label="Known GPay retail value"
        value={loading ? "—" : formatCurrency(valuation?.known_stock_value_at_gpay_retail ?? null)}
        detail={`${valuation?.gpay_retail_unvalued_records ?? 0} records lack complete GPay pricing`}
      />
      <MetricCard
        label="Incoming units"
        value={inventory.incoming.loading ? "—" : formatCount(inventory.incoming.data?.summary.received_units ?? 0)}
        detail="Received stock in the selected date range"
      />
      <MetricCard
        label="Zero Hook stock"
        value={loading ? "—" : formatCount(valuation?.zero_hook_stock_records ?? null)}
        detail="Records with zero stock"
      />
      <MetricCard
        label="Records with Hooks alerts"
        value={loading ? "—" : formatCount(valuation?.alert_records ?? null)}
        detail="Products with an Alerts value"
      />
      <MetricCard
        label="Stock turnover"
        value={inventory.metrics.loading || !metrics ? "—" : formatCount(turnover)}
        detail={turnover === null || turnover === undefined
          ? "Requires known stock and a sales baseline"
          : `Units sold ÷ current known stock over ${formatCount(metrics?.days)} days`}
      />
      <MetricCard
        label="At-risk records"
        value={inventory.metrics.loading || !metrics ? "—" : formatCount(metrics.summary.at_risk_records)}
        detail="Stock cover below 30 days or stocked out"
      />
    </MetricGrid>
  );
}
