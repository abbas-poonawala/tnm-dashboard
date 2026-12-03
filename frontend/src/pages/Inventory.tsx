
import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import DataTable, { type TableColumn } from "../components/DataTable";
import FilterToolbar from "../components/FilterToolbar";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import { Button } from "../components/ui/button";
import { useCatalogue } from "../context/CatalogueContext";
import type { Product } from "../services/api";

type StockFilter = "all" | "in-stock" | "zero-stock" | "unavailable";

function formatNumber(value: number | null): string {
  return value === null ? "—" : value.toLocaleString("en-IN");
}

export default function Inventory() {
  const { products, loading, error, refresh } = useCatalogue();

  const [search, setSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState("all");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");

  const items = useMemo(
    () => [...new Set(products.map((product) => product.item))].sort(),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !query ||
        product.item.toLowerCase().includes(query) ||
        product.shade.toLowerCase().includes(query) ||
        (product.barcode ?? "").toLowerCase().includes(query);

      const matchesItem =
        selectedItem === "all" || product.item === selectedItem;

      const matchesStock =
        stockFilter === "all" ||
        (stockFilter === "in-stock" &&
          product.hook_stock !== null &&
          product.hook_stock > 0) ||
        (stockFilter === "zero-stock" && product.hook_stock === 0) ||
        (stockFilter === "unavailable" && product.hook_stock === null);

      return matchesSearch && matchesItem && matchesStock;
    });
  }, [products, search, selectedItem, stockFilter]);

  const totalHookStock = products.reduce(
    (total, product) => total + (product.hook_stock ?? 0),
    0
  );

  const zeroStockCount = products.filter(
    (product) => product.hook_stock === 0
  ).length;

  const alertCount = products.filter(
    (product) => Boolean(product.alerts?.trim())
  ).length;

  const columns: TableColumn<Product>[] = [
    {
      key: "item",
      label: "Item",
    },
    {
      key: "shade",
      label: "Shade / Variant",
    },
    {
      key: "barcode",
      label: "Barcode",
    },
    {
      key: "hook_stock",
      label: "Hook Stock",
      align: "right",
      render: (_value, row) => formatNumber(row.hook_stock),
    },
    {
      key: "upind",
      label: "UpIND",
      align: "right",
      render: (_value, row) => formatNumber(row.upind),
    },
    {
      key: "uppack",
      label: "UpPACK",
      align: "right",
      render: (_value, row) => formatNumber(row.uppack),
    },
    {
      key: "hook_bhiwandi",
      label: "Bhiwandi",
      align: "right",
      render: (_value, row) => formatNumber(row.hook_bhiwandi),
    },
    {
      key: "alerts",
      label: "Hooks Alert",
      render: (_value, row) => row.alerts?.trim() || "—",
    },
  ];

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">INVENTORY / STOCK OVERVIEW</p>
          <h2>Inventory</h2>
          <p>
            View stock recorded across Hooks, UpIND, UpPACK and Bhiwandi.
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
        title="Inventory overview"
        description="A summary of your registered product stock"
      />

      <div className="metrics-grid">
        <MetricCard
          label="Catalogue records"
          value={loading ? "—" : formatNumber(products.length)}
          detail="Registered Hooks catalogue"
        />

        <MetricCard
          label="Total Hook stock"
          value={loading ? "—" : formatNumber(totalHookStock)}
          detail="Combined available Hook stock"
        />

        <MetricCard
          label="Zero Hook stock"
          value={loading ? "—" : formatNumber(zeroStockCount)}
          detail="Records with zero stock"
        />

        <MetricCard
          label="Records with Hooks alerts"
          value={loading ? "—" : formatNumber(alertCount)}
          detail="Products with an Alerts value"
        />
      </div>

      <section className="overview-table-section">
        <SectionHeader
          title="Stock by shade"
          description={`${filteredProducts.length.toLocaleString("en-IN")} of ${products.length.toLocaleString("en-IN")} records`}
        />

        <FilterToolbar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search item, shade or barcode..."
          filters={
            <>
              <select
                value={selectedItem}
                onChange={(event) => setSelectedItem(event.target.value)}
                aria-label="Filter by item"
              >
                <option value="all">All items</option>
                {items.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <select
                value={stockFilter}
                onChange={(event) =>
                  setStockFilter(event.target.value as StockFilter)
                }
                aria-label="Filter by Hook stock"
              >
                <option value="all">All stock statuses</option>
                <option value="in-stock">In stock</option>
                <option value="zero-stock">Zero stock</option>
                <option value="unavailable">Unavailable</option>
              </select>
            </>
          }
        />

        {loading && (
          <p className="data-message">Loading inventory...</p>
        )}

        {!loading && error && (
          <div className="data-error" role="alert">
            <p>Inventory could not be displayed.</p>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && (
          <DataTable
            columns={columns}
            data={filteredProducts}
            rowKey={(row) =>
              `${row.tab_name}-${row.shade}-${row.barcode ?? ""}`
            }
            emptyMessage="No inventory records match these filters."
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
