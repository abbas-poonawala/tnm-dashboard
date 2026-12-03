
import { useMemo, useState } from "react";
import DataTable, { type TableColumn } from "../components/DataTable";
import FilterToolbar from "../components/FilterToolbar";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import { useCatalogue } from "../context/CatalogueContext";
import type { Product } from "../services/api";

interface CategorySummary {
  category: string;
  sub_categories: string;
  sub_category_count: number;
  product_count: number;
  variant_count: number;
}

function formatNumber(value: number): string {
  return value.toLocaleString("en-IN");
}

export default function Categories() {
  const { products, loading, error, refresh } = useCatalogue();
  const [search, setSearch] = useState("");

  const categorySummaries = useMemo(() => {
    const groups = new Map<
      string,
      {
        subCategories: Set<string>;
        items: Set<string>;
        variantCount: number;
      }
    >();

    products.forEach((product: Product) => {
      const category = product.category?.trim() || "Unassigned";
      const subCategory = product.sub_category?.trim();

      if (!groups.has(category)) {
        groups.set(category, {
          subCategories: new Set<string>(),
          items: new Set<string>(),
          variantCount: 0,
        });
      }

      const group = groups.get(category)!;

      if (subCategory) {
        group.subCategories.add(subCategory);
      }

      group.items.add(product.item);
      group.variantCount += 1;
    });

    return Array.from(groups.entries())
      .map(([category, group]) => ({
        category,
        sub_categories: [...group.subCategories]
          .sort((a, b) => a.localeCompare(b))
          .join(", ") || "—",
        sub_category_count: group.subCategories.size,
        product_count: group.items.size,
        variant_count: group.variantCount,
      }))
      .sort((a, b) => a.category.localeCompare(b.category));
  }, [products]);

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return categorySummaries;

    return categorySummaries.filter((category) =>
      `${category.category} ${category.sub_categories}`
        .toLowerCase()
        .includes(query)
    );
  }, [categorySummaries, search]);

  const totalSubCategories = useMemo(() => {
    const uniquePairs = new Set<string>();

    products.forEach((product) => {
      const category = product.category?.trim() || "Unassigned";
      const subCategory = product.sub_category?.trim();

      if (subCategory) {
        uniquePairs.add(`${category}::${subCategory}`);
      }
    });

    return uniquePairs.size;
  }, [products]);

  const totalProducts = useMemo(
    () => new Set(products.map((product) => product.item)).size,
    [products]
  );

  const columns: TableColumn<CategorySummary>[] = [
    {
      key: "category",
      label: "Category",
    },
    {
      key: "sub_categories",
      label: "Sub Categories",
    },
    {
      key: "sub_category_count",
      label: "Subcategory Count",
      align: "right",
      render: (value) => formatNumber(Number(value)),
    },
    {
      key: "product_count",
      label: "Products",
      align: "right",
      render: (value) => formatNumber(Number(value)),
    },
    {
      key: "variant_count",
      label: "Shade / Variant Records",
      align: "right",
      render: (value) => formatNumber(Number(value)),
    },
  ];

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">CATALOGUE / ORGANISATION</p>
          <h2>Categories</h2>
          <p>
            Explore your product catalogue by category and subcategory.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
        >
          {loading ? "Loading..." : "Refresh data"}
        </button>
      </div>

      <SectionHeader
        title="Category overview"
        description="A breakdown of your registered catalogue structure"
      />

      <div className="metrics-grid">
        <MetricCard
          label="Categories"
          value={loading ? "—" : formatNumber(categorySummaries.length)}
          detail="Including unassigned records"
        />

        <MetricCard
          label="Subcategories"
          value={loading ? "—" : formatNumber(totalSubCategories)}
          detail="Unique category and subcategory combinations"
        />

        <MetricCard
          label="Products"
          value={loading ? "—" : formatNumber(totalProducts)}
          detail="Distinct registered items"
        />

        <MetricCard
          label="Shade / variant records"
          value={loading ? "—" : formatNumber(products.length)}
          detail="Records across the catalogue"
        />
      </div>

      <section className="overview-table-section">
        <SectionHeader
          title="All categories"
          description="Category and subcategory information from the Hooks Registry"
        />

        <FilterToolbar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search categories or subcategories..."
        />

        {loading && (
          <p className="data-message">Loading categories...</p>
        )}

        {!loading && error && (
          <div className="data-error" role="alert">
            <p>Couldn't load category data.</p>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && (
          <DataTable
            columns={columns}
            data={filteredCategories}
            rowKey={(row) => row.category}
            emptyMessage="No matching categories found."
          />
        )}

        {!loading && !error && (
          <p className="data-message">
            Showing {formatNumber(filteredCategories.length)} of{" "}
            {formatNumber(categorySummaries.length)} categories
          </p>
        )}
      </section>
    </div>
  );
}
