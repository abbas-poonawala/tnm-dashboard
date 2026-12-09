import { useMemo } from "react";
import DataTable, { type TableColumn } from "../DataTable";
import FilterBar from "../FilterBar";
import SectionHeader from "../SectionHeader";
import ServerPagination from "../ServerPagination";
import StateMessage from "../StateMessage";
import { Button } from "../ui/button";
import { formatCount, formatCurrency } from "../../lib/format";
import { useAnalyticsDateRange } from "../../context/AnalyticsDateRangeContext";
import { exportPath, type ProductAnalyticsRow } from "../../services/api";
import type { ProductAnalytics } from "./useProductAnalytics";

type ProductSalesTableProps = {
  analytics: ProductAnalytics;
};

export default function ProductSalesTable({ analytics }: ProductSalesTableProps) {
  const { range } = useAnalyticsDateRange();
  const {
    analyticsCategory,
    setAnalyticsCategory,
    analyticsItemDraft,
    setAnalyticsItemDraft,
    analyticsItem,
    setAnalyticsItem,
    analyticsOffset,
    setAnalyticsOffset,
    selectedAnalyticsProduct,
    setSelectedAnalyticsProduct,
    analyticsResource,
    productAnalytics,
  } = analytics;

  const columns = useMemo<TableColumn<ProductAnalyticsRow>[]>(() => [
    { key: "category", label: "Category" },
    { key: "item", label: "Article" },
    {
      key: "shade",
      label: "Shade / variant",
      sortable: false,
      render: (_value, row) => (
        <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedAnalyticsProduct(row)}>
          {row.shade || "View product"}
        </Button>
      ),
    },
    { key: "matched_product_revenue", label: "Recorded revenue", align: "right", render: (value) => formatCurrency(value as string) },
    { key: "recorded_item_profit", label: "Recorded profit", align: "right", render: (value) => formatCurrency(value as string) },
    { key: "recorded_margin_percent", label: "Recorded margin", align: "right", render: (value) => value === null ? "—" : `${value}%` },
    { key: "quantity_sold", label: "Qty sold", align: "right", render: (value) => formatCount(value as string) },
    { key: "bill_count", label: "Bills", align: "right", render: (value) => formatCount(value as number) },
  ], [setSelectedAnalyticsProduct]);

  return (
    <section className="overview-table-section">
      <SectionHeader
        title="Product sales analytics"
        description="Select a category, article and shade to inspect recorded sales performance"
        action={productAnalytics ? (
          <FilterBar
            filters={
              <>
                <label>
                  <span>Category</span>
                  <select
                    value={analyticsCategory}
                    onChange={(event) => {
                      setAnalyticsCategory(event.target.value);
                      setAnalyticsOffset(0);
                      setSelectedAnalyticsProduct(null);
                    }}
                    aria-label="Filter product analytics by category"
                  >
                    <option value="all">All categories</option>
                    {productAnalytics.available_categories.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Article</span>
                  <select
                    value={analyticsItemDraft}
                    onChange={(event) => setAnalyticsItemDraft(event.target.value)}
                    aria-label="Filter product analytics by article"
                  >
                    <option value="">All articles</option>
                    {productAnalytics.available_items.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAnalyticsItem(analyticsItemDraft);
                    setAnalyticsOffset(0);
                    setSelectedAnalyticsProduct(null);
                  }}
                >
                  Apply filters
                </Button>
              </>
            }
          />
        ) : undefined}
      />
      {analyticsResource.loading && <StateMessage variant="loading">Loading product analytics...</StateMessage>}
      {analyticsResource.error && (
        <StateMessage variant="error" title="Could not load product analytics.">{analyticsResource.error}</StateMessage>
      )}
      {productAnalytics && (
        <>
          <p className="data-message">
            {formatCount(productAnalytics.total)} product variants in result.
          </p>
          <DataTable
            columns={columns}
            data={productAnalytics.products}
            rowKey={(row) => `${row.category}-${row.item}-${row.shade}`}
            exportFileName="tnm-product-sales.csv"
            exportPath={exportPath("products", {
              ...range,
              category: analyticsCategory === "all" ? "" : analyticsCategory,
              item: analyticsItem,
            })}
            emptyMessage="No product sales match these filters."
          />
          {productAnalytics.total > 100 && (
            <ServerPagination
              offset={analyticsOffset}
              pageSize={100}
              total={productAnalytics.total}
              loading={analyticsResource.loading}
              onOffsetChange={setAnalyticsOffset}
            />
          )}
          {selectedAnalyticsProduct && (
            <aside className="analytics-product-detail">
              <div className="analytics-product-detail-heading">
                <div>
                  <p className="eyebrow">PRODUCT DETAIL</p>
                  <h4>{selectedAnalyticsProduct.item}</h4>
                  <p>
                    {selectedAnalyticsProduct.category}
                    {selectedAnalyticsProduct.sub_category ? ` / ${selectedAnalyticsProduct.sub_category}` : ""}
                    {" / "}{selectedAnalyticsProduct.shade || "No shade"}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setSelectedAnalyticsProduct(null)}>
                  Close
                </Button>
              </div>
              <dl className="transaction-detail-metrics">
                <div><dt>Barcode</dt><dd>{selectedAnalyticsProduct.barcode || "—"}</dd></div>
                <div><dt>Hook stock</dt><dd>{formatCount(selectedAnalyticsProduct.hook_stock)}</dd></div>
                <div><dt>Cash price</dt><dd>{formatCurrency(selectedAnalyticsProduct.cash_price)}</dd></div>
                <div><dt>GPay price</dt><dd>{formatCurrency(selectedAnalyticsProduct.gpay_price)}</dd></div>
                <div><dt>Recorded revenue</dt><dd>{formatCurrency(selectedAnalyticsProduct.matched_product_revenue)}</dd></div>
                <div><dt>Recorded profit</dt><dd>{formatCurrency(selectedAnalyticsProduct.recorded_item_profit)}</dd></div>
              </dl>
            </aside>
          )}
        </>
      )}
    </section>
  );
}
