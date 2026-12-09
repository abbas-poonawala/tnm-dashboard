import { useMemo, useState } from "react";
import DataTable from "../DataTable";
import FilterBar from "../FilterBar";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import type { Product } from "../../services/api";
import { stockColumns } from "./inventoryColumns";

type StockFilter = "all" | "in-stock" | "zero-stock" | "unavailable";

export default function InventoryCatalogue({
  products,
  loading,
  error,
}: {
  products: Product[];
  loading: boolean;
  error: string | null;
}) {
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
      const matchesSearch = !query
        || product.item.toLowerCase().includes(query)
        || product.shade.toLowerCase().includes(query)
        || (product.barcode ?? "").toLowerCase().includes(query);
      const matchesItem = selectedItem === "all" || product.item === selectedItem;
      const matchesStock = stockFilter === "all"
        || (stockFilter === "in-stock" && product.hook_stock !== null && product.hook_stock > 0)
        || (stockFilter === "zero-stock" && product.hook_stock === 0)
        || (stockFilter === "unavailable" && product.hook_stock === null);
      return matchesSearch && matchesItem && matchesStock;
    });
  }, [products, search, selectedItem, stockFilter]);

  return (
    <section className="overview-table-section">
      <SectionHeader
        title="Stock by shade"
        description={`${filteredProducts.length.toLocaleString("en-IN")} of ${products.length.toLocaleString("en-IN")} records`}
        action={
          <FilterBar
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
                  {items.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                <select
                  value={stockFilter}
                  onChange={(event) => setStockFilter(event.target.value as StockFilter)}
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
        }
      />
      {loading && <StateMessage variant="loading" announce={false}>Loading inventory...</StateMessage>}
      {!loading && error && <StateMessage variant="error" title="Could not load inventory.">{error}</StateMessage>}
      {!loading && !error && (
        <DataTable
          columns={stockColumns}
          data={filteredProducts}
          rowKey={(row) => `${row.tab_name}-${row.shade}-${row.barcode ?? ""}`}
          emptyMessage="No inventory records match these filters."
        />
      )}
      {!loading && !error && (
        <p className="data-message">
          Showing {filteredProducts.length.toLocaleString("en-IN")} of {products.length.toLocaleString("en-IN")} product records
        </p>
      )}
    </section>
  );
}
