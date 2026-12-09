import { lazy, Suspense } from "react";
import ChartSkeleton from "../charts/ChartSkeleton";
import DataTable from "../DataTable";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { formatCount } from "../../lib/format";
import { useAnalyticsDateRange } from "../../context/AnalyticsDateRangeContext";
import { exportPath } from "../../services/api";
import { riskColumns } from "./inventoryColumns";
import type { InventoryData } from "./useInventoryData";

const StockByCategoryChart = lazy(() => import("../charts/InventoryCategoryCharts").then((module) => ({ default: module.StockByCategoryChart })));
const InventoryValueChart = lazy(() => import("../charts/InventoryCategoryCharts").then((module) => ({ default: module.InventoryValueChart })));
const DaysOfStockChart = lazy(() => import("../charts/InventoryCategoryCharts").then((module) => ({ default: module.DaysOfStockChart })));
const SellThroughChart = lazy(() => import("../charts/InventoryCategoryCharts").then((module) => ({ default: module.SellThroughChart })));

export default function InventoryAnalytics({ inventory }: { inventory: InventoryData }) {
  const { range } = useAnalyticsDateRange();
  const { data, loading, error } = inventory.metrics;
  if (loading && !data) return <StateMessage variant="loading">Loading inventory analytics...</StateMessage>;
  if (error) return <StateMessage variant="error" title="Could not load inventory analytics.">{error}</StateMessage>;
  if (!data) return null;

  const valueExcluded = data.categories.filter((row) => row.stock_value_at_cost === null || row.stock_value_at_cash_retail === null).length;
  const coverageExcluded = data.categories.filter((row) => row.days_of_stock === null).length;
  const sellThroughExcluded = data.categories.filter((row) => row.sell_through_percent === null).length;

  return (
    <>
      <section className="overview-table-section">
        <SectionHeader title="Stock on hand by category" description="Packet-aware known stock units across all locations." />
        <Suspense fallback={<ChartSkeleton />}>
          <StockByCategoryChart rows={data.categories} excludedCount={0} />
        </Suspense>
      </section>

      <section className="overview-table-section">
        <SectionHeader title="Stock value: cost vs cash retail" description="Recorded stock valuation; categories with incomplete values are excluded." />
        <Suspense fallback={<ChartSkeleton />}>
          <InventoryValueChart rows={data.categories} excludedCount={valueExcluded} />
        </Suspense>
      </section>

      <section className="overview-table-section">
        <SectionHeader title="Days of stock left" description={`Current known stock divided by ${formatCount(data.days)} days of sales velocity; 14 days is the reference threshold. ${formatCount(data.summary.unknown_stock_records)} unknown stock records leave affected categories blank.`} />
        <Suspense fallback={<ChartSkeleton />}>
          <DaysOfStockChart rows={data.categories} excludedCount={coverageExcluded} />
        </Suspense>
      </section>

      <section className="overview-table-section">
        <SectionHeader title="Stock-out risk" description="Ranked by severity, then days of stock. Records without assessable stock or sales velocity are excluded." />
        <DataTable
          columns={riskColumns}
          data={data.risk_rows}
          rowKey={(row) => `${row.category}-${row.item}-${row.shade}`}
          exportFileName="tnm-stock-out-risk.csv"
          exportPath={exportPath("inventory-risk", range)}
          emptyMessage="No stocked products have sales velocity in this range."
        />
        <p className="data-message">
          {formatCount(data.summary.unassessable_records)} records could not be assessed for stock-out risk.
        </p>
      </section>

      <section className="overview-table-section">
        <SectionHeader title="Sell-through by category" description="Units sold divided by units sold plus current known stock." />
        <Suspense fallback={<ChartSkeleton />}>
          <SellThroughChart rows={data.categories} excludedCount={sellThroughExcluded} />
        </Suspense>
      </section>
    </>
  );
}
