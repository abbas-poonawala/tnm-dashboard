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

type InventoryAnalyticsProps = {
  inventory: InventoryData;
  view?: "all" | "graphs" | "risk";
};

export default function InventoryAnalytics({ inventory, view = "all" }: InventoryAnalyticsProps) {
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
      {view !== "risk" && (
        <>
          <section className="overview-table-section">
            <SectionHeader title="Stock on hand by category" description="Known stock units across all locations." />
            <Suspense fallback={<ChartSkeleton />}>
              <StockByCategoryChart rows={data.categories} excludedCount={0} />
            </Suspense>
          </section>

          <section className="overview-table-section">
            <SectionHeader title="Stock value: cost vs cash retail" description="Categories missing cost or cash retail values are left out." />
            <Suspense fallback={<ChartSkeleton />}>
              <InventoryValueChart rows={data.categories} excludedCount={valueExcluded} />
            </Suspense>
          </section>

          <section className="overview-table-section">
            <SectionHeader title="Days of stock left" description={`Current known stock divided by ${formatCount(data.days)} days of sales. The reference line is 14 days. ${formatCount(data.summary.unknown_stock_records)} records with unknown stock are left out.`} />
            <Suspense fallback={<ChartSkeleton />}>
              <DaysOfStockChart rows={data.categories} excludedCount={coverageExcluded} />
            </Suspense>
          </section>

          <section className="overview-table-section">
            <SectionHeader title="Sell-through by category" description="Units sold compared with units sold plus current stock." />
            <Suspense fallback={<ChartSkeleton />}>
              <SellThroughChart rows={data.categories} excludedCount={sellThroughExcluded} />
            </Suspense>
          </section>
        </>
      )}

      {view !== "graphs" && (
        <section className="overview-table-section">
          <SectionHeader title="Stock-out risk" description="Ranked by risk, then days of stock left. Records without stock or sales history are left out." />
          <DataTable
            columns={riskColumns}
            data={data.risk_rows}
            rowKey={(row) => `${row.category}-${row.item}-${row.shade}`}
            exportFileName="tnm-stock-out-risk.csv"
            exportPath={exportPath("inventory-risk", range)}
            emptyMessage="No stocked products have sales history in this range."
          />
          <p className="data-message">
            {formatCount(data.summary.unassessable_records)} records could not be checked for stock-out risk.
          </p>
        </section>
      )}
    </>
  );
}
