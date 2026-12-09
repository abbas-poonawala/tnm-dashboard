import DataTable from "../DataTable";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { incomingColumns } from "./inventoryColumns";
import type { InventoryData } from "./useInventoryData";

export default function IncomingStock({ inventory }: { inventory: InventoryData }) {
  const { data, loading, error } = inventory.incoming;
  return (
    <section className="overview-table-section">
      <SectionHeader
        title="Incoming stock"
        description="Receipts recorded in Incoming Log; this view does not track outgoing stock."
      />
      {loading && <StateMessage variant="loading">Loading incoming stock...</StateMessage>}
      {error && <StateMessage variant="error" title="Could not load incoming stock.">{error}</StateMessage>}
      {data && !data.available && <StateMessage variant="empty">{data.note}</StateMessage>}
      {data?.available && (
        <DataTable
          columns={incomingColumns}
          data={data.records}
          rowKey={(row) => `${row.source_row}-${row.item}-${row.shade}`}
          emptyMessage="No incoming stock in this date range."
        />
      )}
    </section>
  );
}
