import PageIntro from "../components/PageIntro";
import MetricGrid from "../components/MetricGrid";
import { useCallback, useState } from "react";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import BasketCooccurrence from "../components/basket/BasketCooccurrence";
import StateMessage from "../components/StateMessage";
import { RefreshCw } from "lucide-react";
import DataTable, { type TableColumn } from "../components/DataTable";
import FilterBar from "../components/FilterBar";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import PageTabs, { TabPanel } from "../components/PageTabs";
import { Button } from "../components/ui/button";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useApiResource } from "../hooks/useApiResource";
import { formatCount } from "../lib/format";
import {
  getProductAffinity,
  type BasketCombinationType,
  type ProductAffinityCombination,
  type ProductAffinityRecommendation,
} from "../services/api";

const combinationColumns: TableColumn<ProductAffinityCombination>[] = [
  {
    key: "items",
    label: "Articles",
    sortable: false,
    render: (_value, row) => (
      <div className="table-stack">
        {row.item_details.map((detail) => (
          <div key={detail.item}>
            <strong>{detail.item}</strong>
            {detail.shades.length > 0 && (
              <span className="table-secondary-text">
                Shades in date range: {detail.shades.join(", ")}
              </span>
            )}
          </div>
        ))}
      </div>
    ),
  },
  {
    key: "count",
    label: "Bills together",
    align: "right",
    render: (value) => formatCount(value as number),
  },
];

const recommendationColumns: TableColumn<ProductAffinityRecommendation>[] = [
  { key: "product", label: "When customers buy" },
  { key: "suggested_product", label: "They also often buy" },
  {
    key: "count",
    label: "Bills together",
    align: "right",
    render: (value) => formatCount(value as number),
  },
];

const TABS = [
  { id: "summary", label: "Summary" },
  { id: "overlap", label: "Overlap" },
  { id: "combinations", label: "Combinations" },
  { id: "suggestions", label: "Suggestions" },
] as const;

type BasketTab = (typeof TABS)[number]["id"];

export default function Basket() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const [search, setSearch] = useState("");
  const [combinationType, setCombinationType] =
    useState<BasketCombinationType>("popular_pairs");
  const [minBillsInput, setMinBillsInput] = useState("3");
  const [activeTab, setActiveTab] = useState<BasketTab>("summary");
  const minBills = Math.min(
    1000,
    Math.max(2, Math.round(Number(minBillsInput)) || 2)
  );

  const fetchAffinity = useCallback(
    () =>
      getProductAffinity({
        ...range,
        combination_type: combinationType,
        search,
        min_bills: minBills,
      }),
    [range, combinationType, search, minBills]
  );
  const resource = useApiResource(
    `product-affinity:${rangeKey}:${combinationType}:${search}:${minBills}`,
    fetchAffinity
  );
  const data = resource.data;
  const warnings = data ? [
    data.summary.excluded_duplicate_bill_numbers > 0
      ? `Duplicate bill numbers excluded: ${formatCount(data.summary.excluded_duplicate_bill_numbers)}.`
      : null,
    data.summary.skipped_large_bills > 0
      ? `Very large bills skipped: ${formatCount(data.summary.skipped_large_bills)}.`
      : null,
  ].filter((warning): warning is string => warning !== null) : [];

  return (
    <div className="overview-page">
      <PageIntro>
        <div>
          <p className="eyebrow">SALES / BASKET & CROSS-SELL</p>
          <h2>Basket & cross-sell</h2>
          <p>
            Find articles that appear together in bills and see useful
            complementary product suggestions.
            <ContextualQuip
              trigger={resource.error ? "apiError" : "productsDataIssues"}
              active={Boolean(resource.error) || warnings.length > 0}
            />
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => void resource.refresh()}
          disabled={resource.loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          {resource.loading ? "Loading..." : "Refresh"}
        </Button>
      </PageIntro>

      <DataQualityNotice warnings={warnings} />

      <section className="overview-table-section">
        <SectionHeader
          title="Find product combinations"
          description="Repeated quantities and shades count as one article per bill. The global analytics date range applies."
          action={
            <FilterBar
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search article name"
              filters={
                <>
                  <label>
                    <span>Combination type</span>
                    <select
                      value={combinationType}
                      onChange={(event) => {
                        const nextValue = event.target.value;
                        if (
                          nextValue === "popular_pairs" ||
                          nextValue === "groups_of_3" ||
                          nextValue === "all"
                        ) {
                          setCombinationType(nextValue);
                        }
                      }}
                    >
                      <option value="popular_pairs">Popular pairs</option>
                      <option value="groups_of_3">Groups of 3</option>
                      <option value="all">All combinations</option>
                    </select>
                  </label>
                  <label>
                    <span>Minimum bills together</span>
                    <input
                      type="number"
                      min="2"
                      max="1000"
                      step="1"
                      value={minBillsInput}
                      onChange={(event) => setMinBillsInput(event.target.value)}
                      onBlur={() => setMinBillsInput(String(minBills))}
                    />
                  </label>
                </>
              }
            />
          }
        />
      </section>

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Basket analysis views"
        idPrefix="basket"
      />

      {resource.error && (
        <StateMessage variant="error" title="Could not load basket analysis.">{resource.error}</StateMessage>
      )}
      {resource.loading && !data && (
        <StateMessage variant="loading">Analysing bills...</StateMessage>
      )}
      {data?.summary.truncated && (
        <p className="data-message" role="status">
          Larger groups were left out to keep the analysis responsive. Raise
          the minimum bills or choose a smaller combination type.
        </p>
      )}

      {data && (
        <>
          <TabPanel
            id="basket-panel-summary"
            labelledBy="basket-tab-summary"
            active={activeTab === "summary"}
          >
          <MetricGrid>
            <MetricCard
              label="Bills analysed"
              value={formatCount(data.summary.bill_count)}
              detail="Unique bill numbers"
            />
            <MetricCard
              label="Combinations found"
              value={formatCount(data.summary.combination_count)}
              detail={`Seen in at least ${formatCount(data.summary.minimum_bills)} bills`}
            />
            <MetricCard
              label="Cross-sell suggestions"
              value={formatCount(data.summary.recommendation_count)}
              detail="Ranked by bills containing both articles"
            />
            <MetricCard
              label="Duplicate bill numbers excluded"
              value={formatCount(data.summary.excluded_duplicate_bill_numbers)}
              detail="Ambiguous bill numbers are not counted"
            />
          </MetricGrid>
          </TabPanel>

          <TabPanel
            id="basket-panel-overlap"
            labelledBy="basket-tab-overlap"
            active={activeTab === "overlap"}
          >
          <section className="overview-table-section">
            <SectionHeader
              title="Article co-occurrence"
              description="The top 30 articles by bill frequency, with pair counts from the filtered affinity results."
            />
            <BasketCooccurrence data={data.co_occurrence} />
          </section>
          </TabPanel>

          <TabPanel
            id="basket-panel-combinations"
            labelledBy="basket-tab-combinations"
            active={activeTab === "combinations"}
          >
          <section className="overview-table-section">
            <SectionHeader
              title="Frequently bought together"
              description="Article combinations ranked by the number of bills they share."
            />
            <DataTable
              columns={combinationColumns}
              data={data.combinations}
              rowKey={(row) => row.items.join("|")}
              emptyMessage="No combinations match these filters."
            />
          </section>
          </TabPanel>

          <TabPanel
            id="basket-panel-suggestions"
            labelledBy="basket-tab-suggestions"
            active={activeTab === "suggestions"}
          >
          <section className="overview-table-section">
            <SectionHeader
              title="Cross-sell recommendations"
              description="When customers buy one article, they also often buy the suggested article. Suggestions rank by bills containing both."
            />
            <DataTable
              columns={recommendationColumns}
              data={data.recommendations}
              rowKey={(row) => `${row.product}=>${row.suggested_product}`}
              emptyMessage="No recommendations match these filters."
            />
          </section>
          </TabPanel>
        </>
      )}
    </div>
  );
}
