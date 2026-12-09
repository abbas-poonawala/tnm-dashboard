import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import DataTable, { type TableColumn } from "../DataTable";
import FilterBar from "../FilterBar";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { Button } from "../ui/button";
import { formatCount, formatCurrency } from "../../lib/format";
import type { Product } from "../../services/api";
import { buildProductRows, priceRange, type ProductRow } from "./productRows";

type ProductCatalogueProps = {
  products: Product[];
  loading: boolean;
  error: string | null;
};

export default function ProductCatalogue({
  products,
  loading,
  error,
}: ProductCatalogueProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [subCategoryFilter, setSubCategoryFilter] = useState("all");

  const categories = useMemo(
    () => Array.from(new Set(products.map((product) => product.category?.trim() || "Unassigned")))
      .sort((left, right) => left.localeCompare(right)),
    [products]
  );
  const subCategories = useMemo(
    () => Array.from(new Set(
      products
        .filter((product) => categoryFilter === "all" || (product.category?.trim() || "Unassigned") === categoryFilter)
        .map((product) => product.sub_category?.trim() || "Unassigned")
    )).sort((left, right) => left.localeCompare(right)),
    [products, categoryFilter]
  );
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const category = product.category?.trim() || "Unassigned";
      const subCategory = product.sub_category?.trim() || "Unassigned";
      return (categoryFilter === "all" || category === categoryFilter)
        && (subCategoryFilter === "all" || subCategory === subCategoryFilter)
        && (!query || [product.item, product.shade, product.barcode]
          .some((value) => value?.toLowerCase().includes(query)));
    });
  }, [products, search, categoryFilter, subCategoryFilter]);
  const rows = useMemo(() => buildProductRows(filteredProducts), [filteredProducts]);

  const columns = useMemo<TableColumn<ProductRow>[]>(() => [
    {
      key: "item",
      label: "Product",
      render: (_value, row, { isExpanded, toggleExpanded }) => row.is_group ? (
        <div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={toggleExpanded}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? "Collapse variants" : "Expand variants"}
          >
            {isExpanded ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
          </Button>{" "}
          <strong>{row.item}</strong>
          <span className="data-message"> ({row.variant_count} shades)</span>
        </div>
      ) : row.item,
    },
    { key: "category", label: "Category", render: (_value, row) => row.category || "—" },
    { key: "sub_category", label: "Subcategory", render: (_value, row) => row.sub_category || "—" },
    {
      key: "shade",
      label: "Shade / variant",
      render: (_value, row) => row.is_group ? "—" : (
        <div>
          {row.shade || "—"}
          {row.original_shade_number && <div className="data-message">Original no. {row.original_shade_number}</div>}
        </div>
      ),
    },
    { key: "barcode", label: "Barcode", render: (_value, row) => row.is_group ? "—" : row.barcode || "—" },
    { key: "packet_size", label: "Packet size", align: "right", render: (value) => formatCount(value as number | string | null) },
    {
      key: "cash_price",
      label: "Cash price",
      align: "right",
      render: (_value, row) => row.is_group
        ? priceRange(row.subRows?.map((variant) => variant.cash_price) ?? [])
        : formatCurrency(row.cash_price),
    },
    {
      key: "gpay_price",
      label: "GPay price",
      align: "right",
      render: (_value, row) => row.is_group ? priceRange(row.subRows?.map((variant) => variant.gpay_price) ?? []) : (
        <div>
          {formatCurrency(row.gpay_price)}
          {row.gpay_price_fallback && <div className="data-message">Cash price fallback</div>}
        </div>
      ),
    },
    { key: "hook_stock", label: "Hook stock", align: "right", render: (value) => formatCount(value as number | null) },
    { key: "upind", label: "UpIND", align: "right", render: (value) => formatCount(value as number | null) },
    { key: "uppack", label: "UpPACK", align: "right", render: (value) => formatCount(value as number | null) },
    { key: "hook_bhiwandi", label: "Bhiwandi", align: "right", render: (value) => formatCount(value as number | null) },
    { key: "alerts", label: "Alerts", render: (_value, row) => row.is_group ? "—" : row.alerts?.trim() || "—" },
  ], []);

  const hasFilters = categoryFilter !== "all" || subCategoryFilter !== "all" || Boolean(search);

  return (
    <>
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
                    {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                  </select>
                  <select
                    value={subCategoryFilter}
                    onChange={(event) => setSubCategoryFilter(event.target.value)}
                    aria-label="Filter by subcategory"
                  >
                    <option value="all">All subcategories</option>
                    {subCategories.map((subCategory) => <option key={subCategory} value={subCategory}>{subCategory}</option>)}
                  </select>
                  {hasFilters && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearch("");
                        setCategoryFilter("all");
                        setSubCategoryFilter("all");
                      }}
                    >
                      Clear filters
                    </Button>
                  )}
                </>
              }
            />
          }
        />
        {loading && <StateMessage variant="loading" announce={false}>Loading products...</StateMessage>}
        {!loading && error && <StateMessage variant="error" title="Could not load product data.">{error}</StateMessage>}
        {!loading && !error && (
          <DataTable
            columns={columns}
            data={rows}
            rowKey={(row) => row.id}
            getSubRows={(row) => row.subRows}
            rowClassName={(row) => row.is_group ? "data-table-group-row" : "data-table-variant-row"}
            emptyMessage="No matching products found."
            initialSorting={[{ id: "item", desc: false }]}
          />
        )}
      </section>
    </>
  );
}
