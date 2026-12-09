import { lazy, Suspense } from "react";
import DataTable, { type TableColumn } from "../DataTable";
import FilterBar from "../FilterBar";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import ChartSkeleton from "../charts/ChartSkeleton";
import { formatCurrency, formatCount, formatItemShade } from "../../lib/format";
import type { ProductRollupRow } from "../../services/api";
import type { ProductAnalytics } from "./useProductAnalytics";

const RankedBarChart = lazy(() => import("../charts/RankedBarChart"));
const ProductMarginVolumeChart = lazy(() => import("../charts/ProductMarginVolumeChart"));

const rollupColumns: TableColumn<ProductRollupRow>[] = [
  { key: "category", label: "Category" },
  { key: "item", label: "Product", render: (_value, row) => formatItemShade(row.item, row.shade) },
  { key: "matched_product_revenue", label: "Revenue", align: "right", render: (value) => formatCurrency(value as string) },
  { key: "category_share_percent", label: "Category share", align: "right", render: (value) => value === null ? "—" : `${value}%` },
  { key: "shade_concentration_percent", label: "Top shade share", align: "right", render: (value) => value === null ? "—" : `${value}%` },
  { key: "units_per_day", label: "Units / day", align: "right", render: (value) => value === null ? "—" : formatCount(value as string) },
  { key: "stock_value_at_cost", label: "Stock value at cost", align: "right", render: (value) => formatCurrency(value as string | null) },
];

type ProductPerformanceProps = {
  analytics: ProductAnalytics;
  marginTarget: number;
};

export default function ProductPerformance({
  analytics,
  marginTarget,
}: ProductPerformanceProps) {
  const {
    paretoData,
    paretoRows,
    paretoFilter,
    marginResource,
    marginRows,
    marginFilter,
    marginLevel,
    setMarginLevel,
    rollupResource,
    rollupLevel,
    setRollupLevel,
    rollupRows,
    scatterRows,
  } = analytics;

  return (
    <>
      <section className="overview-table-section">
        <SectionHeader
          title="Revenue concentration"
          description="Products ranked by revenue, with cumulative share"
          action={paretoData ? (
            <FilterBar
              searchValue={paretoFilter.search}
              onSearchChange={paretoFilter.setSearch}
              searchLabel="Search product"
              searchPlaceholder="Search by article or shade"
              searchType="text"
              topN={paretoFilter.topN}
              onTopNChange={paretoFilter.setTopN}
              topNOptions={[5, 10, 20, 50]}
            />
          ) : undefined}
        />
        {paretoData && (
          <Suspense fallback={<ChartSkeleton />}>
            <RankedBarChart
              rows={paretoFilter.filtered}
              height={320}
              showCumulative
              valueLabel="Revenue"
              excludedCount={paretoRows.length - paretoFilter.filtered.length}
            />
          </Suspense>
        )}
      </section>

      <section className="overview-table-section">
        <SectionHeader
          title="Margin by product or category"
          description={`Recorded item profit as a share of matched revenue. Target: ${marginTarget}%.`}
          action={marginResource.data ? (
            <FilterBar
              searchValue={marginFilter.search}
              onSearchChange={marginFilter.setSearch}
              topN={marginFilter.topN}
              onTopNChange={marginFilter.setTopN}
              filters={
                <label>
                  <span>Level</span>
                  <select
                    value={marginLevel}
                    onChange={(event) => setMarginLevel(event.target.value as typeof marginLevel)}
                    aria-label="Margin level"
                  >
                    <option value="product">Product</option>
                    <option value="category">Category</option>
                  </select>
                </label>
              }
            />
          ) : undefined}
        />
        {marginResource.loading && <StateMessage variant="loading">Loading margin analytics...</StateMessage>}
        {marginResource.error && <StateMessage variant="error" title="Could not load margin analytics.">{marginResource.error}</StateMessage>}
        {marginResource.data && (
          <Suspense fallback={<ChartSkeleton />}>
            <RankedBarChart
              rows={marginFilter.filtered}
              unit="%"
              target={marginTarget}
              targetLabel={`Target ${marginTarget}%`}
              valueLabel="Margin"
              height={360}
              excludedCount={marginRows.length - marginFilter.filtered.length}
            />
          </Suspense>
        )}
      </section>

      <section className="overview-table-section">
        <SectionHeader
          title="Item and shade rollup"
          description="Revenue, category share, velocity, concentration and stock value"
          action={rollupResource.data ? (
            <FilterBar
              filters={
                <label>
                  <span>Level</span>
                  <select
                    value={rollupLevel}
                    onChange={(event) => setRollupLevel(event.target.value as typeof rollupLevel)}
                    aria-label="Product rollup level"
                  >
                    <option value="item">Item</option>
                    <option value="shade">Shade</option>
                  </select>
                </label>
              }
            />
          ) : undefined}
        />
        {rollupResource.loading && <StateMessage variant="loading">Loading product rollup...</StateMessage>}
        {rollupResource.error && <StateMessage variant="error" title="Could not load product rollup.">{rollupResource.error}</StateMessage>}
        {rollupResource.data && (
          <>
            <DataTable
              columns={rollupColumns}
              data={rollupRows}
              rowKey={(row) => `${row.category}-${row.item}-${row.shade ?? "item"}`}
              emptyMessage="No products match this period."
            />
            <Suspense fallback={<ChartSkeleton />}>
              <ProductMarginVolumeChart
                rows={scatterRows}
                sourceRowCount={rollupRows.length}
              />
            </Suspense>
          </>
        )}
      </section>
    </>
  );
}
