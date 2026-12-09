
import { useCallback, useMemo, useState } from "react";
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import ServerPagination from "../components/ServerPagination";
import StateMessage from "../components/StateMessage";

import DataTable, { type TableColumn } from "../components/DataTable";
import FilterBar from "../components/FilterBar";
import RankedBarChart from "../components/charts/RankedBarChart";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import { Button } from "../components/ui/button";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useCatalogue } from "../context/CatalogueContext";
import { useApiResource } from "../hooks/useApiResource";
import { useFilteredRows } from "../hooks/useFilteredRows";
import {
  getPareto,
  getProductAnalytics,
  getProductMargin,
  getProductRollup,
  type Product,
  type ProductLevel,
  type ProductAnalyticsRow,
  type ProductRollupLevel,
  type ProductRollupRow,
} from "../services/api";
import { loadSettings } from "../lib/settings";
import {
  analyticsQualityWarnings,
  formatCount,
  formatCurrency,
  formatItemShade,
  mergeWarnings,
} from "../lib/format";

interface ProductRow extends Product {
  id: string;
  is_group: boolean;
  variant_count: number;
  subRows?: ProductRow[];
}

function completeTotal(values: (number | null)[]): number | null {
  if (values.some((value) => value === null)) return null;

  return values.reduce<number>(
    (total, value) => total + (value ?? 0),
    0
  );
}

function priceRange(values: (number | null)[]): string {
  const available = values.filter(
    (value): value is number => value !== null
  );

  if (!available.length) return "—";

  const minimum = Math.min(...available);
  const maximum = Math.max(...available);

  return minimum === maximum
    ? formatCurrency(minimum)
    : `${formatCurrency(minimum)} – ${formatCurrency(maximum)}`;
}

function buildProductRows(products: Product[]): ProductRow[] {
  const groups = new Map<string, Product[]>();

  products.forEach((product) => {
    const key = JSON.stringify([
      product.category,
      product.sub_category,
      product.item,
      product.tab_name,
    ]);

    const group = groups.get(key) ?? [];
    group.push(product);
    groups.set(key, group);
  });

  return Array.from(groups.entries()).map(([key, variants]) => {
    const first = variants[0];

    const subRows: ProductRow[] = variants.map(
      (product, index) => ({
        ...product,
        id: `${key}-${index}`,
        is_group: false,
        variant_count: 0,
      })
    );

    return {
      ...first,
      id: key,
      is_group: true,
      variant_count: variants.length,
      shade: "",
      barcode: null,
      cash_price: null,
      gpay_price: null,
      gpay_price_fallback: false,
      alerts: null,
      hook_stock: completeTotal(
        variants.map((product) => product.hook_stock)
      ),
      upind: completeTotal(
        variants.map((product) => product.upind)
      ),
      uppack: completeTotal(
        variants.map((product) => product.uppack)
      ),
      hook_bhiwandi: completeTotal(
        variants.map((product) => product.hook_bhiwandi)
      ),
      original_shade_number: null,
      subRows,
    };
  });
}

export default function Products() {
  const { products, loading, error, refresh } = useCatalogue();
  const { range, key: rangeKey } = useAnalyticsDateRange();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [subCategoryFilter, setSubCategoryFilter] = useState("all");
  const [analyticsCategory, setAnalyticsCategory] = useState("all");
  const [analyticsItemDraft, setAnalyticsItemDraft] = useState("");
  const [analyticsItem, setAnalyticsItem] = useState("");
  const [analyticsOffset, setAnalyticsOffset] = useState(0);
  const [marginLevel, setMarginLevel] = useState<ProductLevel>("product");
  const [rollupLevel, setRollupLevel] = useState<ProductRollupLevel>("item");
  const [marginTarget] = useState(() => loadSettings().marginTarget);
  const [selectedAnalyticsProduct, setSelectedAnalyticsProduct] =
    useState<ProductAnalyticsRow | null>(null);

  const fetchProductAnalytics = useCallback(
    () =>
      getProductAnalytics({
        ...range,
        category: analyticsCategory === "all" ? undefined : analyticsCategory,
        item: analyticsItem || undefined,
        limit: 100,
        offset: analyticsOffset,
      }),
    [range, analyticsCategory, analyticsItem, analyticsOffset]
  );
  const analyticsResource = useApiResource(
    `analytics-products:${rangeKey}:${analyticsCategory}:${analyticsItem}:${analyticsOffset}`,
    fetchProductAnalytics
  );
  const fetchPareto = useCallback(() => getPareto(range), [range]);
  const paretoResource = useApiResource(`pareto:${rangeKey}`, fetchPareto);
  const paretoData = paretoResource.data;
  const paretoRows = useMemo(
    () =>
      (paretoData?.products ?? []).map((row) => ({
        name: formatItemShade(row.item, row.shade),
        value: Number(row.matched_product_revenue),
        cumulative:
          row.cumulative_percent === null
            ? null
            : Number(row.cumulative_percent),
      })),
    [paretoData]
  );
  const {
    filtered: filteredParetoRows,
    search: paretoSearch,
    setSearch: setParetoSearch,
    topN: paretoTopN,
    setTopN: setParetoTopN,
  } = useFilteredRows(paretoRows);
  const fetchMargin = useCallback(
    () => getProductMargin({ ...range, level: marginLevel }),
    [range, marginLevel]
  );
  const marginResource = useApiResource(
    `product-margin:${rangeKey}:${marginLevel}`,
    fetchMargin
  );
  const marginRows = useMemo(
    () =>
      (marginResource.data?.rows ?? []).map((row) => ({
        name: row.name,
        tooltipLabel: formatItemShade(row.name, row.shade),
        value: row.margin_percent === null ? null : Number(row.margin_percent),
      })),
    [marginResource.data]
  );
  const {
    filtered: filteredMarginRows,
    search: marginSearch,
    setSearch: setMarginSearch,
    topN: marginTopN,
    setTopN: setMarginTopN,
  } = useFilteredRows(marginRows);
  const fetchRollup = useCallback(
    () => getProductRollup({ ...range, level: rollupLevel }),
    [range, rollupLevel]
  );
  const rollupResource = useApiResource(
    `product-rollup:${rangeKey}:${rollupLevel}`,
    fetchRollup
  );
  const rollupRows = rollupResource.data?.rows ?? [];
  const scatterRows = rollupRows
    .filter((row) => row.recorded_margin_percent !== null && Number(row.matched_product_revenue) > 0)
    .map((row) => ({
      ...row,
      name: formatItemShade(row.item, row.shade),
      revenue: Number(row.matched_product_revenue),
      margin: Number(row.recorded_margin_percent),
    }));
  const productAnalytics = analyticsResource.data;
  const productWarnings = useMemo(
    () =>
      mergeWarnings(
        productAnalytics ? analyticsQualityWarnings(productAnalytics.data_quality) : [],
        paretoData ? analyticsQualityWarnings(paretoData.data_quality) : [],
        marginResource.data ? analyticsQualityWarnings(marginResource.data.data_quality) : [],
        rollupResource.data ? analyticsQualityWarnings(rollupResource.data.data_quality) : []
      ),
    [productAnalytics, paretoData, marginResource.data, rollupResource.data]
  );

  const categories = useMemo(
    () =>
      Array.from(
        new Set(
          products.map(
            (product) => product.category?.trim() || "Unassigned"
          )
        )
      ).sort((a, b) => a.localeCompare(b)),
    [products]
  );

  const subCategories = useMemo(
    () =>
      Array.from(
        new Set(
          products
            .filter(
              (product) =>
                categoryFilter === "all" ||
                (product.category?.trim() || "Unassigned") === categoryFilter
            )
            .map(
              (product) =>
                product.sub_category?.trim() || "Unassigned"
            )
        )
      ).sort((a, b) => a.localeCompare(b)),
    [products, categoryFilter]
  );

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
      const category = product.category?.trim() || "Unassigned";
      const subCategory =
        product.sub_category?.trim() || "Unassigned";

      const matchesCategory =
        categoryFilter === "all" || category === categoryFilter;

      const matchesSubCategory =
        subCategoryFilter === "all" ||
        subCategory === subCategoryFilter;

      const matchesSearch =
        !query ||
        [
          product.item,
          product.shade,
          product.barcode,
        ].some((value) => value?.toLowerCase().includes(query));

      return (
        matchesCategory &&
        matchesSubCategory &&
        matchesSearch
      );
    });
  }, [products, search, categoryFilter, subCategoryFilter]);

  const rows = useMemo(
    () => buildProductRows(filteredProducts),
    [filteredProducts]
  );

  const columns = useMemo<TableColumn<ProductRow>[]>(
    () => [
      {
        key: "item",
        label: "Product",
        render: (_value, row, { isExpanded, toggleExpanded }) => {
          if (!row.is_group) return row.item;

          return (
            <div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={toggleExpanded}
                aria-expanded={isExpanded}
                aria-label={isExpanded ? "Collapse variants" : "Expand variants"}
              >
                {isExpanded ? (
                  <ChevronDown aria-hidden="true" />
                ) : (
                  <ChevronRight aria-hidden="true" />
                )}
              </Button>{" "}
              <strong>{row.item}</strong>
              <span className="data-message"> ({row.variant_count} shades)</span>
            </div>
          );
        },
      },
      {
        key: "category",
        label: "Category",
        render: (_value, row) => row.category || "—",
      },
      {
        key: "sub_category",
        label: "Subcategory",
        render: (_value, row) => row.sub_category || "—",
      },
      {
        key: "shade",
        label: "Shade / variant",
        render: (_value, row) => {
          if (row.is_group) return "—";

          return (
            <div>
              {row.shade || "—"}
              {row.original_shade_number && (
                <div className="data-message">
                  Original no. {row.original_shade_number}
                </div>
              )}
            </div>
          );
        },
      },
      {
        key: "barcode",
        label: "Barcode",
        render: (_value, row) =>
          row.is_group ? "—" : row.barcode || "—",
      },
      {
        key: "packet_size",
        label: "Packet size",
        align: "right",
        render: (value) => formatCount(value as number | string | null),
      },
      {
        key: "cash_price",
        label: "Cash price",
        align: "right",
        render: (_value, row) =>
          row.is_group
            ? priceRange(row.subRows?.map((variant) => variant.cash_price) ?? [])
            : formatCurrency(row.cash_price),
      },
      {
        key: "gpay_price",
        label: "GPay price",
        align: "right",
        render: (_value, row) => {
          if (row.is_group) {
            return priceRange(row.subRows?.map((variant) => variant.gpay_price) ?? []);
          }

          return (
            <div>
              {formatCurrency(row.gpay_price)}
              {row.gpay_price_fallback && (
                <div className="data-message">Cash price fallback</div>
              )}
            </div>
          );
        },
      },
      {
        key: "hook_stock",
        label: "Hook stock",
        align: "right",
        render: (value) => formatCount(value as number | string | null),
      },
      {
        key: "upind",
        label: "UpIND",
        align: "right",
        render: (value) => formatCount(value as number | string | null),
      },
      {
        key: "uppack",
        label: "UpPACK",
        align: "right",
        render: (value) => formatCount(value as number | string | null),
      },
      {
        key: "hook_bhiwandi",
        label: "Bhiwandi",
        align: "right",
        render: (value) => formatCount(value as number | string | null),
      },
      {
        key: "alerts",
        label: "Alerts",
        render: (_value, row) =>
          row.is_group ? "—" : row.alerts?.trim() || "—",
      },
    ],
    []
  );

  const analyticsColumns: TableColumn<ProductAnalyticsRow>[] = [
    { key: "category", label: "Category" },
    { key: "item", label: "Article" },
    {
      key: "shade",
      label: "Shade / Variant",
      sortable: false,
      render: (_value, row) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setSelectedAnalyticsProduct(row)}
        >
          {row.shade || "View product"}
        </Button>
      ),
    },
    {
      key: "matched_product_revenue",
      label: "Recorded revenue",
      align: "right",
      render: (value) => formatCurrency(value as string),
    },
    {
      key: "recorded_item_profit",
      label: "Recorded profit",
      align: "right",
      render: (value) => formatCurrency(value as string),
    },
    {
      key: "recorded_margin_percent",
      label: "Recorded margin",
      align: "right",
      render: (value) => value === null ? "—" : `${value}%`,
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

  const rollupColumns: TableColumn<ProductRollupRow>[] = [
    { key: "category", label: "Category" },
    { key: "item", label: "Product", render: (_value, row) => formatItemShade(row.item, row.shade) },
    { key: "matched_product_revenue", label: "Revenue", align: "right", render: (value) => formatCurrency(value as string) },
    { key: "category_share_percent", label: "Category share", align: "right", render: (value) => value === null ? "—" : `${value}%` },
    { key: "shade_concentration_percent", label: "Top shade share", align: "right", render: (value) => value === null ? "—" : `${value}%` },
    { key: "units_per_day", label: "Units / day", align: "right", render: (value) => value === null ? "—" : formatCount(value as string) },
    { key: "stock_value_at_cost", label: "Stock value at cost", align: "right", render: (value) => formatCurrency(value as string | null) },
  ];

  const totalProducts = new Set(
    products.map((product) => product.item)
  ).size;

  const totalCategories = new Set(
    products.map(
      (product) => product.category?.trim() || "Unassigned"
    )
  ).size;

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setSubCategoryFilter("all");
  };

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">CATALOGUE / PRODUCT LIST</p>
          <h2>Products</h2>
          <p>
            Browse registered products, shades, pricing and stock.
            <ContextualQuip
              trigger={error || analyticsResource.error ? "apiError" : "productsDataIssues"}
              active={Boolean(error || analyticsResource.error || productWarnings.length)}
            />
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          {loading ? "Loading..." : "Refresh data"}
        </Button>
      </div>

      <SectionHeader
        title="Product overview"
        description="A summary of your registered Hooks catalogue"
      />
      <DataQualityNotice warnings={productWarnings} />

      <div className="metrics-grid">
        <MetricCard
          label="Products"
          value={loading ? "—" : formatCount(totalProducts)}
          detail="Distinct registered items"
        />

        <MetricCard
          label="Shade / variant records"
          value={loading ? "—" : formatCount(products.length)}
          detail="Records across the catalogue"
        />

        <MetricCard
          label="Categories"
          value={loading ? "—" : formatCount(totalCategories)}
          detail="Including unassigned records"
        />

        <MetricCard
          label="Filtered records"
          value={loading ? "—" : formatCount(filteredProducts.length)}
          detail="Matching current filters"
        />
      </div>
      <section className="overview-table-section">
        <SectionHeader title="Revenue concentration" description="Products ranked by revenue, with cumulative share" />
        {paretoData && (
          <>
          <FilterBar
            searchValue={paretoSearch}
            onSearchChange={setParetoSearch}
            searchLabel="Search product"
            searchPlaceholder="Search by article or shade"
            searchType="text"
            topN={paretoTopN}
            onTopNChange={setParetoTopN}
            topNOptions={[5, 10, 20, 50]}
          />
          <RankedBarChart
            rows={filteredParetoRows}
            height={320}
            showCumulative
            valueLabel="Revenue"
          />
        </>
      )}
    </section>
      <section className="overview-table-section">
        <SectionHeader title="Margin by product or category" description={`Recorded item profit as a share of matched revenue. Target: ${marginTarget}%.`} />
        {marginResource.loading && <StateMessage variant="loading">Loading margin analytics...</StateMessage>}
        {marginResource.error && <StateMessage variant="error" title="Could not load margin analytics.">{marginResource.error}</StateMessage>}
        {marginResource.data && (
          <>
            <FilterBar
              searchValue={marginSearch}
              onSearchChange={setMarginSearch}
              topN={marginTopN}
              onTopNChange={setMarginTopN}
              filters={
                <label>
                  <span>Level</span>
                  <select
                    value={marginLevel}
                    onChange={(event) => setMarginLevel(event.target.value as ProductLevel)}
                    aria-label="Margin level"
                  >
                    <option value="product">Product</option>
                    <option value="category">Category</option>
                  </select>
                </label>
              }
            />
            <RankedBarChart rows={filteredMarginRows} unit="%" target={marginTarget} targetLabel={`Target ${marginTarget}%`} valueLabel="Margin" height={360} />
          </>
        )}
      </section>
      <section className="overview-table-section">
        <SectionHeader title="Item and shade rollup" description="Revenue, category share, velocity, concentration and stock value" />
        {rollupResource.loading && <StateMessage variant="loading">Loading product rollup...</StateMessage>}
        {rollupResource.error && <StateMessage variant="error" title="Could not load product rollup.">{rollupResource.error}</StateMessage>}
        {rollupResource.data && (
          <>
            <div className="analytics-filter-toolbar">
              <label><span>Level</span><select value={rollupLevel} onChange={(event) => setRollupLevel(event.target.value as ProductRollupLevel)} aria-label="Product rollup level">
                <option value="item">Item</option><option value="shade">Shade</option>
              </select></label>
            </div>
            <DataTable columns={rollupColumns} data={rollupRows} rowKey={(row) => `${row.category}-${row.item}-${row.shade ?? "item"}`} emptyMessage="No products match this period." />
            <div
              className="analytics-chart"
              role="img"
              aria-label={`Revenue versus margin for ${scatterRows.length} product records.`}
            >
              <ResponsiveContainer width="100%" height={320}>
                <ScatterChart>
                  <CartesianGrid stroke="var(--border-subtle)" />
                  <XAxis dataKey="revenue" name="Revenue" tickFormatter={(value: number) => formatCurrency(value)} />
                  <YAxis dataKey="margin" name="Margin" unit="%" />
                  <Tooltip formatter={(value, name) => name === "Revenue" ? formatCurrency(Number(value)) : `${Number(value).toFixed(2)}%`} />
                  <Scatter data={scatterRows} fill="var(--chart-1)" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </section>
      <section className="overview-table-section">
        <SectionHeader
          title="Product sales analytics"
          description="Select a category, article and shade to inspect recorded sales performance"
        />
        {analyticsResource.loading && (
          <StateMessage variant="loading">
            Loading product analytics...
          </StateMessage>
        )}
        {analyticsResource.error && (
          <StateMessage variant="error" title="Could not load product analytics.">
            {analyticsResource.error}
          </StateMessage>
        )}
        {productAnalytics && (
          <>
            <div className="analytics-filter-toolbar">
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
            </div>
            <p className="data-message">
              {formatCount(productAnalytics.total)} product variants in result.
            </p>
            <DataTable
              columns={analyticsColumns}
              data={productAnalytics.products}
              rowKey={(row) => `${row.category}-${row.item}-${row.shade}`}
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
                      {selectedAnalyticsProduct.sub_category
                        ? ` / ${selectedAnalyticsProduct.sub_category}`
                        : ""}
                      {" / "}
                      {selectedAnalyticsProduct.shade || "No shade"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedAnalyticsProduct(null)}
                  >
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
      <section className="overview-table-section">
        <SectionHeader
          title="All products"
          description="Expand a product to inspect its individual shades and variants"
          action={
            <FilterBar
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search product, shade or barcode..."
              filters={
                <>
                  <select
                    value={categoryFilter}
                    onChange={(event) => {
                      setCategoryFilter(event.target.value);
                      setSubCategoryFilter("all");
                    }}
                    aria-label="Filter by category"
                  >
                    <option value="all">All categories</option>
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>

                  <select
                    value={subCategoryFilter}
                    onChange={(event) =>
                      setSubCategoryFilter(event.target.value)
                    }
                    aria-label="Filter by subcategory"
                  >
                    <option value="all">All subcategories</option>
                    {subCategories.map((subCategory) => (
                      <option key={subCategory} value={subCategory}>
                        {subCategory}
                      </option>
                    ))}
                  </select>

                  {(categoryFilter !== "all" ||
                    subCategoryFilter !== "all" ||
                    search) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={resetFilters}
                    >
                      Clear filters
                    </Button>
                  )}
                </>
              }
            />
          }
        />

        {loading && (
          <StateMessage variant="loading" announce={false}>
            Loading products...
          </StateMessage>
        )}

        {!loading && error && (
          <StateMessage variant="error" title="Could not load product data.">
            {error}
          </StateMessage>
        )}

        {!loading && !error && (
          <>
            <DataTable
              columns={columns}
              data={rows}
              rowKey={(row) => row.id}
              getSubRows={(row) => row.subRows}
              rowClassName={(row) =>
                row.is_group ? "data-table-group-row" : "data-table-variant-row"
              }
              emptyMessage="No matching products found."
              initialSorting={[{ id: "item", desc: false }]}
            />
          </>
        )}
      </section>
    </div>
  );
}
