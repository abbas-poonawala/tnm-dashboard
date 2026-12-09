import { RefreshCw } from "lucide-react";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import IncomingStock from "../components/inventory/IncomingStock";
import InventoryAgeing from "../components/inventory/InventoryAgeing";
import InventoryAnalytics from "../components/inventory/InventoryAnalytics";
import InventoryCatalogue from "../components/inventory/InventoryCatalogue";
import InventoryMetrics from "../components/inventory/InventoryMetrics";
import { useInventoryData } from "../components/inventory/useInventoryData";
import SectionHeader from "../components/SectionHeader";
import { Button } from "../components/ui/button";
import { useCatalogue } from "../context/CatalogueContext";

export default function Inventory() {
  const { products, response, loading, error, refresh } = useCatalogue();
  const inventory = useInventoryData();
  const hasError = Boolean(
    error
    || inventory.metrics.error
    || inventory.incoming.error
    || inventory.ageing.error
    || inventory.deadStock.error
  );

  const refreshInventory = () => {
    void refresh();
    void inventory.metrics.refresh();
    void inventory.incoming.refresh();
    void inventory.ageing.refresh();
    void inventory.deadStock.refresh();
  };

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">INVENTORY / STOCK OVERVIEW</p>
          <h2>Inventory</h2>
          <p>
            View stock recorded across Hooks, UpIND, UpPACK and Bhiwandi.
            <ContextualQuip
              trigger={hasError ? "apiError" : "productsDataIssues"}
              active={hasError || inventory.warnings.length > 0}
            />
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={refreshInventory}
          disabled={loading || inventory.metrics.loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          {loading || inventory.metrics.loading ? "Loading..." : "Refresh data"}
        </Button>
      </div>

      <DataQualityNotice warnings={inventory.warnings} />

      <SectionHeader
        title="Inventory overview"
        description="Stock valuation, movement and cover from the current catalogue snapshot"
      />
      <InventoryMetrics
        products={products}
        valuation={response?.valuation_summary}
        loading={loading}
        inventory={inventory}
      />
      <InventoryAnalytics inventory={inventory} />
      <InventoryAgeing inventory={inventory} />
      <IncomingStock inventory={inventory} />
      <InventoryCatalogue products={products} loading={loading} error={error} />
    </div>
  );
}
