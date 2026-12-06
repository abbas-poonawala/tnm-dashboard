import { useCallback, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import DataTable, { type TableColumn } from "../components/DataTable";
import { Button } from "../components/ui/button";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useApiResource } from "../hooks/useApiResource";
import { getProductAffinity, type ProductAffinityResponse } from "../services/api";
import { formatCount } from "../lib/format";

function percent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

export default function Basket() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const [mode, setMode] = useState("product_shade");
  const [maxItems, setMaxItems] = useState(4);
  const [minSupport, setMinSupport] = useState(0.01);
  const [minConfidence, setMinConfidence] = useState(0.1);
  const [minLift, setMinLift] = useState(1);
  const [minBills, setMinBills] = useState(3);
  const [applied, setApplied] = useState({ mode, maxItems, minSupport, minConfidence, minLift, minBills });
  const fetchAffinity = useCallback(
    () => getProductAffinity({
      ...range,
      mode: applied.mode,
      max_items: applied.maxItems,
      min_support: applied.minSupport,
      min_confidence: applied.minConfidence,
      min_lift: applied.minLift,
      min_bills: applied.minBills,
    }),
    [range, applied]
  );
  const resource = useApiResource(
    `product-affinity:${rangeKey}:${JSON.stringify(applied)}`,
    fetchAffinity
  );
  const data = resource.data as ProductAffinityResponse | null;

  const combinationColumns = useMemo<TableColumn<ProductAffinityResponse["combinations"][number]>[]>(() => [
    { key: "items", label: "Bought together", render: (value) => (value as string[]).join(" + ") },
    { key: "count", label: "Bills", align: "right", render: (value) => formatCount(value as number) },
    { key: "support", label: "Support", align: "right", render: (value) => percent(value as number) },
  ], []);
  const ruleColumns = useMemo<TableColumn<ProductAffinityResponse["rules"][number]>[]>(() => [
    { key: "from", label: "When customer buys", render: (value) => (value as string[]).join(" + ") },
    { key: "to", label: "Also recommend", render: (value) => (value as string[]).join(" + ") },
    { key: "count", label: "Bills", align: "right", render: (value) => formatCount(value as number) },
    { key: "confidence", label: "Confidence", align: "right", render: (value) => percent(value as number) },
    { key: "lift", label: "Lift", align: "right", render: (value) => (value as number).toFixed(2) },
  ], []);

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">SALES / MARKET BASKET ANALYSIS</p>
          <h2>Basket & Cross-sell</h2>
          <p>See which products and shades are purchased together, then use the strongest rules for recommendations.</p>
        </div>
        <Button variant="outline" size="sm" type="button" onClick={() => void resource.refresh()} disabled={resource.loading}>
          <RefreshCw size={14} aria-hidden="true" /> {resource.loading ? "Loading..." : "Refresh"}
        </Button>
      </div>

      <section className="overview-table-section">
        <SectionHeader title="Analysis settings" description="Uses unique items per valid bill; repeated quantities do not inflate basket frequency." />
        <div className="analytics-filter-toolbar">
          <label><span>Item identity</span><select value={mode} onChange={(event) => setMode(event.target.value)}>
            <option value="product">Product</option>
            <option value="product_shade">Product + shade</option>
            <option value="shade">Shade only (mixes different products)</option>
            <option value="category_shade">Category + shade</option>
          </select></label>
          <label><span>Max combination size</span><select value={maxItems} onChange={(event) => setMaxItems(Number(event.target.value))}>
            {[2, 3, 4, 5].map((size) => <option key={size} value={size}>{size} items</option>)}
          </select></label>
          <label><span>Min bills together</span><input type="number" min="2" max="1000" step="1" value={minBills} onChange={(event) => setMinBills(Math.max(2, Math.round(Number(event.target.value) || 2)))} /></label>
          <label><span>Min support</span><input type="number" min="0" max="1" step="0.01" value={minSupport} onChange={(event) => setMinSupport(Number(event.target.value))} /></label>
          <label><span>Min confidence</span><input type="number" min="0" max="1" step="0.05" value={minConfidence} onChange={(event) => setMinConfidence(Number(event.target.value))} /></label>
          <label><span>Min lift</span><input type="number" min="0" step="0.1" value={minLift} onChange={(event) => setMinLift(Number(event.target.value))} /></label>
          <Button type="button" size="sm" onClick={() => setApplied({ mode, maxItems, minSupport, minConfidence, minLift, minBills })}>Apply</Button>
        </div>
      </section>

      {resource.error && <div className="data-error" role="alert">{resource.error}</div>}
      {resource.loading && !data && <p className="data-message">Analysing bills...</p>}
      {data?.summary.truncated && <p className="data-message">Too many possible combinations, so larger groups were not searched. Raise the minimum bills to see them.</p>}
      {data && (data.summary.skipped_large_bills ?? 0) > 0 && <p className="data-message">{formatCount(data.summary.skipped_large_bills)} very large bills were skipped for groups of this size.</p>}
      {data && <>
        <div className="metrics-grid">
          <MetricCard label="Valid bills analysed" value={formatCount(data.summary.bill_count)} detail="Unique bill numbers only" />
          <MetricCard label="Frequent combinations" value={formatCount(data.summary.combination_count)} detail={`Seen in at least ${formatCount(data.summary.minimum_bills ?? 2)} bills`} />
          <MetricCard label="Cross-sell rules" value={formatCount(data.summary.rule_count)} detail="Meets confidence and lift" />
          <MetricCard label="Duplicate bills excluded" value={formatCount(data.summary.excluded_duplicate_bill_numbers)} detail="Excluded to avoid double-counting" />
        </div>
        <section className="overview-table-section">
          <SectionHeader title="Frequently bought together" description="Combinations of 2 to 5 distinct items in the same bill." />
          <DataTable columns={combinationColumns} data={data.combinations} rowKey={(row) => row.items.join("|")} emptyMessage="No combinations meet these thresholds. Lower minimum support to explore more." />
        </section>
        <section className="overview-table-section">
          <SectionHeader title="Cross-sell recommendations" description="Rules rank what else tends to appear when the customer buys the selected item or group." />
          <DataTable columns={ruleColumns} data={data.rules} rowKey={(row) => `${row.from.join("|")}=>${row.to.join("|")}`} emptyMessage="No rules meet these thresholds. Try lowering confidence or lift." />
        </section>
      </>}
    </div>
  );
}
