import PageIntro from "../components/PageIntro";
import MetricGrid from "../components/MetricGrid";
import ServerPagination from "../components/ServerPagination";
import StateMessage from "../components/StateMessage";
import { useCallback, useState } from "react";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import FilterBar from "../components/FilterBar";
import MetricCard from "../components/MetricCard";
import ProfitabilityInsights from "../components/profitability/ProfitabilityInsights";
import SectionHeader from "../components/SectionHeader";
import PageTabs, { TabPanel } from "../components/PageTabs";
import { Button } from "../components/ui/button";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useApiResource } from "../hooks/useApiResource";
import {
  analyticsQualityWarnings,
  formatCount,
  formatCurrency,
} from "../lib/format";
import {
  getProfitabilityAnalytics,
  exportPath,
  type ProfitabilityAnalytics,
} from "../services/api";
import { RefreshCw } from "lucide-react";

type ProfitabilityRow = ProfitabilityAnalytics["products"][number];

const TABS = [
  { id: "summary", label: "Summary" },
  { id: "insights", label: "Insights" },
  { id: "products", label: "Products" },
] as const;

type ProfitabilityTab = (typeof TABS)[number]["id"];

export default function Profitability() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const [categoryDraft, setCategoryDraft] = useState("");
  const [itemDraft, setItemDraft] = useState("");
  const [category, setCategory] = useState("");
  const [item, setItem] = useState("");
  const [offset, setOffset] = useState(0);
  const [activeTab, setActiveTab] = useState<ProfitabilityTab>("summary");

  const fetchProfitability = useCallback(
    () =>
      getProfitabilityAnalytics({
        ...range,
        category: category || undefined,
        item: item || undefined,
        limit: 100,
        offset,
      }),
    [range, category, item, offset]
  );
  const resource = useApiResource(
    `analytics-profitability:${rangeKey}:${category}:${item}:${offset}`,
    fetchProfitability
  );
  const result = resource.data;
  const warnings = result
    ? analyticsQualityWarnings(result.data_quality)
    : [];

  const columns: TableColumn<ProfitabilityRow>[] = [
    { key: "category", label: "Category" },
    { key: "item", label: "Product" },
    { key: "shade", label: "Shade / Variant" },
    {
      key: "matched_product_revenue",
      label: "Recorded product revenue",
      align: "right",
      render: (value) => formatCurrency(value as string),
    },
    {
      key: "recorded_item_profit",
      label: "Recorded item profit",
      align: "right",
      render: (value) => formatCurrency(value as string),
    },
    {
      key: "recorded_margin_percent",
      label: "Recorded margin",
      align: "right",
      render: (value) => value === null ? "—" : `${value}%`,
    },
    {
      key: "quantity_sold",
      label: "Qty sold",
      align: "right",
      render: (value) => formatCount(value as string),
    },
    {
      key: "bill_count",
      label: "Bills",
      align: "right",
      render: (value) => formatCount(value as number),
    },
  ];

  function applyFilters() {
    setCategory(categoryDraft.trim());
    setItem(itemDraft.trim());
    setOffset(0);
  }

  return (
    <div className="overview-page">
      <PageIntro>
        <div>
          <p className="eyebrow">SALES / PROFIT ANALYSIS</p>
          <h2>Profitability</h2>
          <p>
            Historical profit and revenue remain as recorded. Current list
            prices are used only to compare discount leakage, never to reprice sales.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void resource.refresh()}
          disabled={resource.loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          {resource.loading ? "Loading..." : "Refresh"}
        </Button>
      </PageIntro>

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Profitability views"
        idPrefix="profitability"
      />

      {resource.loading && (
        <StateMessage variant="loading">Loading profitability...</StateMessage>
      )}
      {resource.error && (
        <StateMessage variant="error" title="Could not load profitability data.">
          {resource.error}
        </StateMessage>
      )}

      <TabPanel
        id="profitability-panel-summary"
        labelledBy="profitability-tab-summary"
        active={activeTab === "summary"}
      >
      <SectionHeader
        title="Profitability summary"
        description="Date range is shared with Overview, Categories and Products"
        action={
          <FilterBar
            searchValue={itemDraft}
            onSearchChange={setItemDraft}
            searchPlaceholder="Exact article name"
            filters={
              <label>
                <span>Category</span>
                <input
                  value={categoryDraft}
                  onChange={(event) => setCategoryDraft(event.target.value)}
                  placeholder="Exact category"
                />
              </label>
            }
            actions={
              <>
                <Button type="button" variant="outline" size="sm" onClick={applyFilters}>
                  Apply filters
                </Button>
                {(category || item) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCategoryDraft("");
                      setItemDraft("");
                      setCategory("");
                      setItem("");
                      setOffset(0);
                    }}
                  >
                    Clear
                  </Button>
                )}
              </>
            }
          />
        }
      />

      {result && (
        <>
          <DataQualityNotice
            warnings={warnings}
          />
          <MetricGrid>
            <MetricCard
              label="Recorded revenue"
              value={formatCurrency(result.summary.matched_product_revenue)}
              detail="Matched BillItems.Total"
            />
            <MetricCard
              label="Gross profit"
              value={formatCurrency(result.waterfall.gross_profit)}
              detail={result.summary.recorded_margin_percent === null ? "Recorded Bills.Total Profit" : `${result.summary.recorded_margin_percent}% recorded item margin`}
            />
            <MetricCard
              label="Profit after charges"
              value={formatCurrency(result.waterfall.profit_after_charges)}
              detail={`${formatCurrency(result.waterfall.courier_charges)} courier + ${formatCurrency(result.waterfall.gpay_charges)} GPay`}
            />
            <MetricCard
              label="Discount leakage"
              value={formatCurrency(result.discount_leakage.discount_leakage)}
              detail={result.discount_leakage.leakage_percent === null ? "No comparable list value" : `${Number(result.discount_leakage.leakage_percent).toFixed(2)}% against current list prices`}
            />
          </MetricGrid>
          <p className="data-message">
            {formatCount(result.summary.line_count)} matched lines; {formatCount(result.summary.profitable_line_count)} profitable and {formatCount(result.summary.loss_line_count)} loss lines using recorded item profit.
          </p>
        </>
      )}
      </TabPanel>

      {result && (
        <>
          <TabPanel
            id="profitability-panel-insights"
            labelledBy="profitability-tab-insights"
            active={activeTab === "insights"}
          >
            <ProfitabilityInsights result={result} />
          </TabPanel>

          <TabPanel
            id="profitability-panel-products"
            labelledBy="profitability-tab-products"
            active={activeTab === "products"}
          >
          <section className="overview-table-section">
            <SectionHeader
              title="Product profitability"
              description={`${formatCount(result.total)} product variants`}
            />
            <DataTable
              columns={columns}
              data={result.products}
              rowKey={(row) => `${row.category}-${row.item}-${row.shade}`}
              exportFileName="tnm-product-profitability.csv"
              exportPath={exportPath("profitability", { ...range, category, item })}
              emptyMessage="No matched product lines are available for this date range and filter."
            />
            {result.total > 100 && (
              <ServerPagination
                offset={offset}
                pageSize={100}
                total={result.total}
                loading={resource.loading}
                onOffsetChange={setOffset}
              />
            )}
          </section>
      </TabPanel>
        </>
      )}
    </div>
  );
}
