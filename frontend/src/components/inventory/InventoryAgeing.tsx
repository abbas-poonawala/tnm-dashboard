import { lazy, Suspense, useMemo } from "react";
import ChartSkeleton from "../charts/ChartSkeleton";
import DataTable from "../DataTable";
import FilterBar from "../FilterBar";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { DEAD_STOCK_WINDOW_OPTIONS } from "../../lib/settings";
import { deadStockColumns } from "./inventoryColumns";
import type { InventoryData } from "./useInventoryData";

const InventoryAgeingChart = lazy(() => import("../charts/InventoryAgeingChart"));

export default function InventoryAgeing({ inventory }: { inventory: InventoryData }) {
  const { ageing, deadStock, deadStockWindow, updateDeadStockWindow } = inventory;
  const ageingChart = useMemo(() => {
    const order = ["Never sold", "90+ days", "60-89 days", "30-59 days", "0-29 days"];
    return order.map((bucket) => ({
      bucket,
      units: (ageing.data?.products ?? [])
        .filter((row) => row.age_bucket === bucket)
        .reduce((sum, row) => sum + row.total_stock_units, 0),
    }));
  }, [ageing.data]);

  return (
    <section className="overview-table-section">
      <SectionHeader
        title="Stock ageing and dead stock"
        description="Age is measured from each shade's last recorded sale; never-sold stock is included."
        action={
          <FilterBar
            filters={
              <label>
                <span>Dead-stock window</span>
                <select
                  value={deadStockWindow}
                  onChange={(event) => updateDeadStockWindow(Number(event.target.value) as 60 | 90)}
                >
                  {DEAD_STOCK_WINDOW_OPTIONS.map((days) => (
                    <option key={days} value={days}>{days} days or more</option>
                  ))}
                </select>
              </label>
            }
          />
        }
      />
      {ageing.loading && <StateMessage variant="loading">Loading stock ageing...</StateMessage>}
      {ageing.error && <StateMessage variant="error" title="Could not load stock ageing.">{ageing.error}</StateMessage>}
      {ageing.data && (
        <Suspense fallback={<ChartSkeleton />}>
          <InventoryAgeingChart
            rows={ageingChart}
            productCount={ageing.data.products.length}
            excludedCount={0}
          />
        </Suspense>
      )}
      {deadStock.loading && <StateMessage variant="loading">Loading dead stock...</StateMessage>}
      {deadStock.error && <StateMessage variant="error" title="Could not load dead stock.">{deadStock.error}</StateMessage>}
      {deadStock.data && (
        <DataTable
          columns={deadStockColumns}
          data={deadStock.data.products}
          rowKey={(row) => `${row.item}-${row.shade}`}
          emptyMessage={`No stock has gone unsold for ${deadStockWindow} days or more.`}
        />
      )}
    </section>
  );
}
