
import { useMemo, useState } from "react";
import DataTable, { type TableColumn } from "../components/DataTable";
import FilterToolbar from "../components/FilterToolbar";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import { useCatalogue } from "../context/CatalogueContext";
import type { Product } from "../services/api";

export default function Overview() {
  const [search, setSearch] = useState("");
  const { products, loading, error } = useCatalogue();

  const stockAlerts = useMemo(
    () =>
      products.filter(
        (product) =>
          product.alerts !== null && product.alerts.trim() !== ""
      ).length,
    [products]
  );

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return products;

    return products.filter((product) =>
      `${product.item} ${product.shade} ${product.barcode ?? ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [products, search]);

  const productColumns: TableColumn<Product>[] = [
    { key: "item", label: "Item" },
    { key: "shade", label: "Shade / Variant" },
    {
      key: "hook_stock",
      label: "Hook stock",
      align: "right",
      render: (value) =>
        value === null ? "—" : value.toLocaleString("en-IN"),
    },
    {
      key: "upind",
      label: "UpIND",
      align: "right",
      render: (value) =>
        value === null ? "—" : value.toLocaleString("en-IN"),
    },
    {
      key: "uppack",
      label: "UpPACK",
      align: "right",
      render: (value) =>
        value === null ? "—" : value.toLocaleString("en-IN"),
    },
    {
      key: "hook_bhiwandi",
      label: "Bhiwandi",
      align: "right",
      render: (value) =>
        value === null ? "—" : value.toLocaleString("en-IN"),
    },
  ];

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">YOUR BUSINESS, AT A GLANCE</p>
          <h2>Good afternoon.</h2>
          <p>Here's what's happening across Threads & More.</p>
        </div>
      </div>

      <SectionHeader
        title="Business overview"
        description="A snapshot of your store's performance"
      />

      <div className="metrics-grid">
        <MetricCard
          label="Total sales"
          value="—"
          detail="Sales data integration pending"
          trend="Not connected"
        />

        <MetricCard
          label="Total profit"
          value="—"
          detail="Profitability data integration pending"
        />

        <MetricCard
          label="Product records"
          value={loading ? "—" : products.length.toLocaleString("en-IN")}
          detail="Registered Hooks catalogue"
        />

        <MetricCard
          label="Stock alerts"
          value={loading ? "—" : stockAlerts.toLocaleString("en-IN")}
          detail="Products with an Alerts value"
        />
      </div>

      <section className="overview-table-section">
        <SectionHeader
          title="Stock snapshot"
          description="Live inventory data from the Hooks workbook"
        />

        <FilterToolbar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search items, shades or barcodes..."
        />

        {loading && (
          <p className="data-message">Loading inventory...</p>
        )}

        {!loading && error && (
          <div className="data-error">
            <p>Couldn't load inventory data.</p>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && (
          <DataTable
            columns={productColumns}
            data={filteredProducts}
            rowKey={(product) =>
              `${product.item}-${product.shade}`
            }
            emptyMessage="No matching products"
          />
        )}

        {!loading && !error && (
          <p className="data-message">
            Showing {filteredProducts.length.toLocaleString("en-IN")} of{" "}
            {products.length.toLocaleString("en-IN")} product records
          </p>
        )}
      </section>
    </div>
  );
}
