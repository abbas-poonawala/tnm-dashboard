import PageIntro from "../components/PageIntro";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import ProductCatalogue from "../components/products/ProductCatalogue";
import ProductOverviewMetrics from "../components/products/ProductOverviewMetrics";
import ProductPerformance from "../components/products/ProductPerformance";
import ProductSalesTable from "../components/products/ProductSalesTable";
import PageTabs, { TabPanel } from "../components/PageTabs";
import { useProductAnalytics } from "../components/products/useProductAnalytics";
import { Button } from "../components/ui/button";
import { useCatalogue } from "../context/CatalogueContext";
import { loadSettings } from "../lib/settings";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "performance", label: "Performance" },
  { id: "catalogue", label: "Catalogue" },
  { id: "sales", label: "Sales" },
] as const;

type ProductTab = (typeof TABS)[number]["id"];

export default function Products() {
  const { products, loading, error, refresh } = useCatalogue();
  const analytics = useProductAnalytics();
  const [marginTarget] = useState(() => loadSettings().marginTarget);
  const [activeTab, setActiveTab] = useState<ProductTab>("overview");
  const hasError = Boolean(error || analytics.analyticsResource.error);

  return (
    <div className="overview-page">
      <PageIntro>
        <div>
          <p className="eyebrow">CATALOGUE / PRODUCT LIST</p>
          <h2>Products</h2>
          <p>
            Browse registered products, shades, pricing and stock.
            <ContextualQuip
              trigger={hasError ? "apiError" : "productsDataIssues"}
              active={hasError || analytics.warnings.length > 0}
            />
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
          {loading ? "Loading..." : "Refresh"}
        </Button>
      </PageIntro>

      <DataQualityNotice warnings={analytics.warnings} />

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Product views"
        idPrefix="products"
      />

      <TabPanel
        id="products-panel-overview"
        labelledBy="products-tab-overview"
        active={activeTab === "overview"}
      >
        <ProductOverviewMetrics products={products} loading={loading} />
      </TabPanel>
      <TabPanel
        id="products-panel-performance"
        labelledBy="products-tab-performance"
        active={activeTab === "performance"}
      >
        <ProductPerformance analytics={analytics} marginTarget={marginTarget} />
      </TabPanel>
      <TabPanel
        id="products-panel-catalogue"
        labelledBy="products-tab-catalogue"
        active={activeTab === "catalogue"}
      >
        <ProductCatalogue products={products} loading={loading} error={error} />
      </TabPanel>
      <TabPanel
        id="products-panel-sales"
        labelledBy="products-tab-sales"
        active={activeTab === "sales"}
      >
        <ProductSalesTable analytics={analytics} />
      </TabPanel>
    </div>
  );
}
