import PageIntro from "../components/PageIntro";
import MetricGrid from "../components/MetricGrid";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import StateMessage from "../components/StateMessage";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import FilterBar from "../components/FilterBar";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import PageTabs, { TabPanel } from "../components/PageTabs";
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
  getCategoryShare,
  getCategoryShareOverTime,
  type CategoryAnalytics,
} from "../services/api";
import ChartSkeleton from "../components/charts/ChartSkeleton";
import { RefreshCw } from "lucide-react";

const CategoryTreemapChart = lazy(() =>
  import("../components/charts/CategoryCharts").then((module) => ({
    default: module.CategoryTreemapChart,
  }))
);
const CategoryTrendChart = lazy(() =>
  import("../components/charts/CategoryCharts").then((module) => ({
    default: module.CategoryTrendChart,
  }))
);

type CategoryRow = CategoryAnalytics["categories"][number] & {
  sub_categories: string;
};

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "share", label: "Revenue share" },
  { id: "over-time", label: "Over time" },
  { id: "performance", label: "Performance" },
] as const;

type CategoryTab = (typeof TABS)[number]["id"];

export default function Categories() {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<CategoryTab>("overview");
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
  const fetchShare = useCallback(() => getCategoryShare(range), [range]);
  const fetchShareTrend = useCallback(() => getCategoryShareOverTime({ ...range, grain: "monthly" }), [range]);
  const shareResource = useApiResource(`category-share:${rangeKey}`, fetchShare);
  const trendResource = useApiResource(`category-share-trend:${rangeKey}`, fetchShareTrend);
  const treemapRows = (shareResource.data?.categories ?? []).map((row) => ({ name: row.category, value: Number(row.matched_product_revenue) }));
  const trendRows = useMemo(() => (trendResource.data?.series ?? []).map((row) => ({
    period_start: row.period_start,
    ...Object.fromEntries(Object.entries(row.shares).map(([name, value]) => [name, value === null ? null : Number(value)])),
  })), [trendResource.data]);
  const trendCategories = useMemo(() => [...new Set(trendRows.flatMap((row) => Object.keys(row).filter((key) => key !== "period_start")))], [trendRows]);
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
      <PageIntro>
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
          <RefreshCw size={14} aria-hidden="true" />
          {resource.loading ? "Loading..." : "Refresh data"}
        </Button>
      </PageIntro>

      <SectionHeader
        title="Category analytics"
        description="Product revenue and profit use recorded BillItems values for uniquely matched bills"
      />

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Category views"
        idPrefix="categories"
      />

      {resource.loading && (
        <StateMessage variant="loading">Loading category analytics...</StateMessage>
      )}
      {resource.error && (
        <StateMessage variant="error" title="Could not load category analytics.">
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
              title="Could not load catalogue subcategory labels."
            >
              {catalogueError}
            </StateMessage>
          )}
          <TabPanel
            id="categories-panel-overview"
            labelledBy="categories-tab-overview"
            active={activeTab === "overview"}
          >
          <MetricGrid>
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
          </MetricGrid>
          </TabPanel>

          <TabPanel
            id="categories-panel-share"
            labelledBy="categories-tab-share"
            active={activeTab === "share"}
          >
          <section className="overview-table-section">
            <SectionHeader title="Category revenue share" description="Share of matched product revenue in the selected period" />
            {shareResource.error && <StateMessage variant="error" title="Could not load category revenue share.">{shareResource.error}</StateMessage>}
            {shareResource.data && (
              <Suspense fallback={<ChartSkeleton />}>
                <CategoryTreemapChart
                  rows={treemapRows}
                  excludedCount={0}
                />
              </Suspense>
            )}
          </section>
          </TabPanel>

          <TabPanel
            id="categories-panel-over-time"
            labelledBy="categories-tab-over-time"
            active={activeTab === "over-time"}
          >
          <section className="overview-table-section">
            <SectionHeader title="Category share over time" description="Monthly revenue mix by category" />
            {trendResource.error && <StateMessage variant="error" title="Could not load category revenue trend.">{trendResource.error}</StateMessage>}
            {trendResource.data && (
              <Suspense fallback={<ChartSkeleton />}>
                <CategoryTrendChart
                  rows={trendRows}
                  categories={trendCategories}
                  excludedCount={0}
                />
              </Suspense>
            )}
          </section>
          </TabPanel>

          <TabPanel
            id="categories-panel-performance"
            labelledBy="categories-tab-performance"
            active={activeTab === "performance"}
          >
          <section className="overview-table-section">
            <SectionHeader
              title="Category performance"
              description="Use the date range selector above to change the sales period"
              action={
                <FilterBar
                  searchValue={search}
                  onSearchChange={setSearch}
                  searchPlaceholder="Search categories..."
                />
              }
            />
            <DataTable
              columns={columns}
              data={filteredCategories}
              rowKey={(row) => row.category}
              exportFileName="tnm-category-performance.csv"
              emptyMessage="No categories match this search."
            />
          </section>
          </TabPanel>
        </>
      )}
    </div>
  );
}
