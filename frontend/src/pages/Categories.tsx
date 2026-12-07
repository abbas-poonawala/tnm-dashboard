import { useCallback, useMemo, useState } from "react";
import StateMessage from "../components/StateMessage";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import FilterToolbar from "../components/FilterToolbar";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import { Button } from "../components/ui/button";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useCatalogue } from "../context/CatalogueContext";
import { useApiResource } from "../hooks/useApiResource";
import {
  analyticsQualityWarnings,
  formatCount,
  formatCurrency,
} from "../lib/format";
import {
  getCategoryAnalytics,
  type CategoryAnalytics,
} from "../services/api";

type CategoryRow = CategoryAnalytics["categories"][number] & {
  sub_categories: string;
};

export default function Categories() {
  const [search, setSearch] = useState("");
  const {
    products,
    loading: catalogueLoading,
    error: catalogueError,
  } = useCatalogue();
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const fetchCategories = useCallback(
    () => getCategoryAnalytics(range),
    [range]
  );
  const resource = useApiResource(
    `analytics-categories:${rangeKey}`,
    fetchCategories
  );
  const result = resource.data;
  const warnings = result
    ? analyticsQualityWarnings(result.data_quality)
    : [];
  const unassignedProductCount = products.filter(
    (product) => !product.category?.trim()
  ).length;

  const subcategoriesByCategory = useMemo(() => {
    const groups = new Map<string, Set<string>>();
    products.forEach((product) => {
      const category = product.category?.trim() || "Unassigned";
      const subcategory = product.sub_category?.trim();
      if (!subcategory) return;
      const subcategories = groups.get(category) ?? new Set<string>();
      subcategories.add(subcategory);
      groups.set(category, subcategories);
    });
    return groups;
  }, [products]);

  const categoryRows = useMemo(
    () =>
      (result?.categories ?? []).map((category) => ({
        ...category,
        sub_categories: [
          ...(subcategoriesByCategory.get(category.category) ?? []),
        ].sort((left, right) => left.localeCompare(right)).join(", ") || "—",
      })),
    [result, subcategoriesByCategory]
  );

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return categoryRows;
    return categoryRows.filter((category) =>
      `${category.category} ${category.sub_categories}`
        .toLocaleLowerCase()
        .includes(query)
    );
  }, [categoryRows, search]);

  const columns: TableColumn<CategoryRow>[] = [
    { key: "category", label: "Category" },
    { key: "sub_categories", label: "Subcategories" },
    {
      key: "sub_category_count",
      label: "Subcategories",
      align: "right",
      render: (value) => formatCount(value as number),
    },
    {
      key: "product_count",
      label: "Products",
      align: "right",
      render: (value) => formatCount(value as number),
    },
    {
      key: "variant_count",
      label: "Shade / variant records",
      align: "right",
      render: (value) => formatCount(value as number),
    },
    {
      key: "matched_product_revenue",
      label: "Recorded product revenue",
      align: "right",
      render: (value) => formatCurrency(value as string),
    },
    {
      key: "recorded_item_profit",
      label: "Recorded item profit",
      align: "right",
      render: (value) => formatCurrency(value as string),
    },
    {
      key: "quantity_sold",
      label: "Qty sold",
      align: "right",
      render: (value) => formatCount(value as string),
    },
    {
      key: "bill_count",
      label: "Bills",
      align: "right",
      render: (value) => formatCount(value as number),
    },
  ];

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">CATALOGUE / PERFORMANCE</p>
          <h2>Categories</h2>
          <p>
            Catalogue structure and recorded sales performance by category.
            <ContextualQuip
              trigger={
                resource.error || catalogueError
                  ? "apiError"
                  : "categoriesUnassigned"
              }
              active={Boolean(
                resource.error ||
                  catalogueError ||
                  (!catalogueLoading && unassignedProductCount > 0)
              )}
            />
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => void resource.refresh()}
          disabled={resource.loading}
        >
          {resource.loading ? "Loading..." : "Refresh data"}
        </Button>
      </div>

      <SectionHeader
        title="Category analytics"
        description="Product revenue and profit use recorded BillItems values for uniquely matched bills"
      />

      {resource.loading && (
        <StateMessage variant="loading">Loading category analytics...</StateMessage>
      )}
      {resource.error && (
        <StateMessage variant="error" title="Category analytics could not be loaded.">
          {resource.error}
        </StateMessage>
      )}

      {result && (
        <>
          <DataQualityNotice
            warnings={warnings}
          />
          {catalogueLoading && (
            <StateMessage variant="loading">
              Loading catalogue subcategory labels...
            </StateMessage>
          )}
          {catalogueError && (
            <StateMessage
              variant="error"
              title="Catalogue subcategory labels could not be loaded."
            >
              {catalogueError}
            </StateMessage>
          )}
          <div className="metrics-grid">
            <MetricCard
              label="Categories"
              value={formatCount(result.summary.category_count)}
              detail="From the registered catalogue"
            />
            <MetricCard
              label="Products"
              value={formatCount(result.summary.product_count)}
              detail="Distinct registered articles"
            />
            <MetricCard
              label="Shade / variant records"
              value={formatCount(result.summary.variant_count)}
              detail="Across registered products"
            />
          </div>

          <section className="overview-table-section">
            <SectionHeader
              title="Category performance"
              description="Use the date range selector above to change the sales period"
            />
            <FilterToolbar
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search categories..."
            />
            <DataTable
              columns={columns}
              data={filteredCategories}
              rowKey={(row) => row.category}
              emptyMessage="No categories match this search."
            />
          </section>
        </>
      )}
    </div>
  );
}
