
import { useCallback, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import StateMessage from "../components/StateMessage";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useApiResource } from "../hooks/useApiResource";
import { getIncomingStock, getStockAgeing, type IncomingStockResponse, type StockAgeingRow } from "../services/api";
import { RefreshCw } from "lucide-react";
import DataTable, { type TableColumn } from "../components/DataTable";
import FilterBar from "../components/FilterBar";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import { Button } from "../components/ui/button";
import { useCatalogue } from "../context/CatalogueContext";
import type { Product } from "../services/api";

type StockFilter = "all" | "in-stock" | "zero-stock" | "unavailable";

function formatNumber(value: number | null): string {
  return value === null ? "—" : value.toLocaleString("en-IN");
}

function formatMoney(value: number | string | null): string {
  if (value === null) return "—";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
    : "—";
}

export default function Inventory() {
  const { products, response, loading, error, refresh } = useCatalogue();
  const valuation = response?.valuation_summary;
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const fetchIncoming = useCallback(() => getIncomingStock(range), [range]);
  const incoming = useApiResource(`incoming-stock:${rangeKey}`, fetchIncoming);
  const fetchAgeing = useCallback(() => getStockAgeing(), []);
  const ageing = useApiResource("stock-ageing", fetchAgeing);
  const deadStockRows = (ageing.data?.products ?? []).filter((row) => row.age_days === null || row.age_days >= 90);
  const ageingChart = useMemo(() => {
    const order = ["Never sold", "90+ days", "60-89 days", "30-59 days", "0-29 days"];
    return order.map((bucket) => ({
      bucket,
      units: (ageing.data?.products ?? []).filter((row) => row.age_bucket === bucket).reduce((sum, row) => sum + row.total_stock_units, 0),
    }));
  }, [ageing.data]);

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

  const incomingColumns: TableColumn<IncomingStockResponse["records"][number]>[] = [
    { key: "date", label: "Received at" },
    { key: "item", label: "Item" },
    { key: "shade", label: "Shade / Variant" },
    { key: "quantity", label: "Qty received (units)", align: "right" },
    { key: "stock_before", label: "Stock before", align: "right", render: (value) => String(value ?? "—") },
    { key: "stock_after", label: "Stock after", align: "right", render: (value) => String(value ?? "—") },
  ];

  const deadStockColumns: TableColumn<StockAgeingRow>[] = [
    { key: "item", label: "Item" },
    { key: "shade", label: "Shade / Variant" },
    { key: "age_days", label: "Age", align: "right", render: (_value, row) => row.age_days === null ? "Never sold" : `${row.age_days} days` },
    { key: "total_stock_units", label: "Stock units", align: "right", render: (value) => formatNumber(value as number) },
    { key: "stock_value_at_cost", label: "Stock value at cost", align: "right", render: (value) => formatMoney(value as string | null) },
  ];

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
      key: "total_stock_units",
      label: "Total units",
      align: "right",
      render: (_value, row) => formatNumber(row.total_stock_units ?? null),
    },
    {
      key: "cost_price",
      label: "Cost price",
      align: "right",
      render: (_value, row) => formatMoney(row.cost_price ?? null),
    },
    {
      key: "stock_value_at_cost",
      label: "Stock value at cost",
      align: "right",
      render: (_value, row) => formatMoney(row.stock_value_at_cost ?? null),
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
          value={loading ? "—" : formatNumber(valuation?.hook_stock_units ?? null)}
          detail="Combined available Hook stock"
        />

        <MetricCard label="Known total stock units" value={loading ? "—" : formatNumber(valuation?.known_total_stock_units ?? null)} detail={`${valuation?.unknown_stock_records ?? 0} records unavailable because packet stock exists without a packet size`} />
        <MetricCard label="Known stock value at cost" value={loading ? "—" : formatMoney(valuation?.known_stock_value_at_cost ?? null)} detail={`${valuation?.unvalued_stock_records ?? 0} records lack complete stock or cost data`} />
        <MetricCard label="Known cash retail value" value={loading ? "—" : formatMoney(valuation?.known_stock_value_at_cash_retail ?? null)} detail={`${valuation?.cash_retail_unvalued_records ?? 0} records lack complete cash pricing`} />
        <MetricCard label="Known GPay retail value" value={loading ? "—" : formatMoney(valuation?.known_stock_value_at_gpay_retail ?? null)} detail={`${valuation?.gpay_retail_unvalued_records ?? 0} records lack complete GPay pricing`} />
        <MetricCard label="Incoming units" value={incoming.loading ? "—" : formatNumber(incoming.data?.summary.received_units ?? 0)} detail="Received stock in the selected date range" />

        <MetricCard
          label="Zero Hook stock"
          value={loading ? "—" : formatNumber(valuation?.zero_hook_stock_records ?? null)}
          detail="Records with zero stock"
        />

        <MetricCard
          label="Records with Hooks alerts"
          value={loading ? "—" : formatNumber(valuation?.alert_records ?? null)}
          detail="Products with an Alerts value"
        />
      </div>

      <section className="overview-table-section">
        <SectionHeader title="Stock ageing and dead stock" description="Age is measured from each shade's last recorded sale; never-sold stock is included" />
        {ageing.loading && <StateMessage variant="loading">Loading stock ageing...</StateMessage>}
        {ageing.error && <StateMessage variant="error">{ageing.error}</StateMessage>}
        {ageing.data && <>
          <div className="analytics-chart" role="img" aria-label={`Stock units by age bucket across ${ageing.data.products.length} product records.`}><ResponsiveContainer width="100%" height={280}>
            <BarChart data={ageingChart}>
              <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
              <XAxis dataKey="bucket" /><YAxis allowDecimals={false} />
              <Tooltip formatter={(value) => [formatNumber(Number(value)), "Stock units"]} />
              <Bar dataKey="units" fill="var(--chart-1)" />
            </BarChart>
          </ResponsiveContainer></div>
          <DataTable columns={deadStockColumns} data={deadStockRows} rowKey={(row) => `${row.item}-${row.shade}`} emptyMessage="No stock is 90 or more days old." />
        </>}
      </section>
      <section className="overview-table-section">
        <SectionHeader title="Incoming stock" description="Receipts recorded in Incoming Log; this view does not track outgoing stock." />
        {incoming.error && (
          <StateMessage variant="error">{incoming.error}</StateMessage>
        )}
        {incoming.data && !incoming.data.available && (
          <StateMessage variant="empty">{incoming.data.note}</StateMessage>
        )}
        {incoming.data?.available && <DataTable columns={incomingColumns} data={incoming.data.records} rowKey={(row) => `${row.source_row}-${row.item}-${row.shade}`} emptyMessage="No incoming stock in this date range." />}
      </section>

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
          }
        />

        {loading && (
          <StateMessage variant="loading" announce={false}>
            Loading inventory...
          </StateMessage>
        )}

        {!loading && error && (
          <StateMessage variant="error" title="Could not load inventory.">
            {error}
          </StateMessage>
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
