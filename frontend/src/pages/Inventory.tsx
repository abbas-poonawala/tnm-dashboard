import PageIntro from "../components/PageIntro";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import IncomingStock from "../components/inventory/IncomingStock";
import InventoryAgeing from "../components/inventory/InventoryAgeing";
import InventoryAnalytics from "../components/inventory/InventoryAnalytics";
import InventoryCatalogue from "../components/inventory/InventoryCatalogue";
import InventoryMetrics from "../components/inventory/InventoryMetrics";
import { useInventoryData } from "../components/inventory/useInventoryData";
import PageTabs, { TabPanel } from "../components/PageTabs";
import SectionHeader from "../components/SectionHeader";
import { Button } from "../components/ui/button";
import { useCatalogue } from "../context/CatalogueContext";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "graphs", label: "Graphs" },
  { id: "risk", label: "Stock risk" },
  { id: "dead-stock", label: "Dead stock" },
  { id: "incoming", label: "Incoming stock" },
  { id: "catalogue", label: "Stock by shade" },
] as const;

type InventoryTab = (typeof TABS)[number]["id"];

export default function Inventory() {
  const { products, response, loading, error, refresh } = useCatalogue();
  const inventory = useInventoryData();
  const [activeTab, setActiveTab] = useState<InventoryTab>("overview");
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
      <PageIntro>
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
      </PageIntro>

      <DataQualityNotice warnings={inventory.warnings} />

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Inventory views"
        idPrefix="inventory"
      />

      <TabPanel
        id="inventory-panel-overview"
        labelledBy="inventory-tab-overview"
        active={activeTab === "overview"}
      >
        <SectionHeader
          title="Inventory overview"
          description="Stock value, movement and cover from the current catalogue"
        />
        <InventoryMetrics
          products={products}
          valuation={response?.valuation_summary}
          loading={loading}
          inventory={inventory}
        />
      </TabPanel>

      <TabPanel
        id="inventory-panel-graphs"
        labelledBy="inventory-tab-graphs"
        active={activeTab === "graphs"}
      >
        <InventoryAnalytics inventory={inventory} view="graphs" />
      </TabPanel>

      <TabPanel
        id="inventory-panel-risk"
        labelledBy="inventory-tab-risk"
        active={activeTab === "risk"}
      >
        <InventoryAnalytics inventory={inventory} view="risk" />
      </TabPanel>

      <TabPanel
        id="inventory-panel-dead-stock"
        labelledBy="inventory-tab-dead-stock"
        active={activeTab === "dead-stock"}
      >
        <InventoryAgeing inventory={inventory} />
      </TabPanel>

      <TabPanel
        id="inventory-panel-incoming"
        labelledBy="inventory-tab-incoming"
        active={activeTab === "incoming"}
      >
        <IncomingStock inventory={inventory} />
      </TabPanel>

      <TabPanel
        id="inventory-panel-catalogue"
        labelledBy="inventory-tab-catalogue"
        active={activeTab === "catalogue"}
      >
        <InventoryCatalogue products={products} loading={loading} error={error} />
      </TabPanel>
    </div>
  );
}
