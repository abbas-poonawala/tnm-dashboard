import { useState } from "react";
import { RefreshCw } from "lucide-react";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import ProductCatalogue from "../components/products/ProductCatalogue";
import ProductOverviewMetrics from "../components/products/ProductOverviewMetrics";
import ProductPerformance from "../components/products/ProductPerformance";
import ProductSalesTable from "../components/products/ProductSalesTable";
import { useProductAnalytics } from "../components/products/useProductAnalytics";
import { Button } from "../components/ui/button";
import { useCatalogue } from "../context/CatalogueContext";
import { loadSettings } from "../lib/settings";

export default function Products() {
  const { products, loading, error, refresh } = useCatalogue();
  const analytics = useProductAnalytics();
  const [marginTarget] = useState(() => loadSettings().marginTarget);
  const hasError = Boolean(error || analytics.analyticsResource.error);

  return (
    <div className="overview-page">
      <div className="page-intro">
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
          {loading ? "Loading..." : "Refresh data"}
        </Button>
      </div>

      <DataQualityNotice warnings={analytics.warnings} />
      <ProductOverviewMetrics products={products} loading={loading} />
      <ProductPerformance analytics={analytics} marginTarget={marginTarget} />
      <ProductCatalogue products={products} loading={loading} error={error} />
      <ProductSalesTable analytics={analytics} />
    </div>
  );
}
