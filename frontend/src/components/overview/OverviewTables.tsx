import { useMemo, useState } from "react";
import DataTable from "../DataTable";
import FilterBar from "../FilterBar";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { formatCount } from "../../lib/format";
import { useAnalyticsDateRange } from "../../context/AnalyticsDateRangeContext";
import { exportPath, type OverviewAnalytics, type Product } from "../../services/api";
import {
  categoryColumns,
  stockColumns,
  topProductColumns,
} from "./overviewColumns";

type OverviewTablesProps = {
  overview: OverviewAnalytics;
  products: Product[];
  catalogueLoading: boolean;
  catalogueError: string | null;
};

export default function OverviewTables({
  overview,
  products,
  catalogueLoading,
  catalogueError,
}: OverviewTablesProps) {
  const [search, setSearch] = useState("");
  const { range } = useAnalyticsDateRange();
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return products;
    return products.filter((product) =>
      `${product.item} ${product.shade} ${product.barcode ?? ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [products, search]);

  return (
    <>
      <section className="overview-table-section">
        <SectionHeader title="Category breakdown" />
        <DataTable
          columns={categoryColumns}
          data={overview.category_breakdown}
          rowKey={(row) => row.category}
          exportFileName="tnm-category-breakdown.csv"
          exportPath={exportPath("overview-categories", range)}
          emptyMessage="No category sales are available for this date range."
        />
      </section>

      <section className="overview-table-section">
        <SectionHeader
          title="Top-performing products"
          description="Ranked by recorded product revenue"
        />
        <DataTable
          columns={topProductColumns}
          data={overview.top_products}
          rowKey={(row) => `${row.category}-${row.item}-${row.shade}`}
          exportFileName="tnm-top-products.csv"
          exportPath={exportPath("overview-products", range)}
          emptyMessage="No matched product sales are available for this date range."
        />
      </section>

      <section className="overview-table-section">
        <SectionHeader
          title="Stock snapshot"
          description="Live inventory data from the Hooks workbook"
          action={
            <FilterBar
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search items, shades or barcodes..."
            />
          }
        />
        {catalogueLoading && <StateMessage variant="loading">Loading inventory...</StateMessage>}
        {catalogueError && (
          <StateMessage variant="error" title="Could not load inventory data.">{catalogueError}</StateMessage>
        )}
        {!catalogueLoading && !catalogueError && (
          <>
            <DataTable
              columns={stockColumns}
              data={filteredProducts}
              rowKey={(product) => `${product.item}-${product.shade}`}
              emptyMessage="No matching products"
            />
            <p className="data-message">
              Showing {formatCount(filteredProducts.length)} of {formatCount(products.length)} product records
            </p>
          </>
        )}
      </section>
    </>
  );
}
