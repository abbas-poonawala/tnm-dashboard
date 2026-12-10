import MetricGrid from "../MetricGrid";
import MetricCard from "../MetricCard";
import SectionHeader from "../SectionHeader";
import { formatCount } from "../../lib/format";
import type { Product } from "../../services/api";

type ProductOverviewMetricsProps = {
  products: Product[];
  loading: boolean;
};

export default function ProductOverviewMetrics({
  products,
  loading,
}: ProductOverviewMetricsProps) {
  const productCount = new Set(products.map((product) => product.item)).size;
  const categoryCount = new Set(
    products.map((product) => product.category?.trim() || "Unassigned")
  ).size;
  const tabCount = new Set(products.map((product) => product.tab_name)).size;

  return (
    <>
      <SectionHeader
        title="Product overview"
        description="A summary of your registered Hooks catalogue"
      />
      <MetricGrid>
        <MetricCard label="Products" value={loading ? "—" : formatCount(productCount)} detail="Distinct registered items" />
        <MetricCard label="Shade / variant records" value={loading ? "—" : formatCount(products.length)} detail="Records across the catalogue" />
        <MetricCard label="Categories" value={loading ? "—" : formatCount(categoryCount)} detail="Including unassigned records" />
        <MetricCard label="Registered tabs" value={loading ? "—" : formatCount(tabCount)} detail="Source workbook tabs" />
      </MetricGrid>
    </>
  );
}
