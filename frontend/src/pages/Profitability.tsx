import type { FormEvent } from "react";
import StateMessage from "../components/StateMessage";
import { useCallback, useState } from "react";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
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
  type ProfitabilityAnalytics,
} from "../services/api";

type ProfitabilityRow = ProfitabilityAnalytics["products"][number];

export default function Profitability() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const [categoryDraft, setCategoryDraft] = useState("");
  const [itemDraft, setItemDraft] = useState("");
  const [category, setCategory] = useState("");
  const [item, setItem] = useState("");
  const [offset, setOffset] = useState(0);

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

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCategory(categoryDraft.trim());
    setItem(itemDraft.trim());
    setOffset(0);
  }

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">SALES / PROFIT ANALYSIS</p>
          <h2>Profitability</h2>
          <p>
            Historical item profit and revenue as recorded in matched bill
            lines; current price references are not used to recalculate sales.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void resource.refresh()}
          disabled={resource.loading}
        >
          {resource.loading ? "Loading..." : "Refresh"}
        </Button>
      </div>

      <SectionHeader
        title="Profitability summary"
        description="Date range is shared with Overview, Categories and Products"
      />

      {resource.loading && (
        <StateMessage variant="loading">Loading profitability...</StateMessage>
      )}
      {resource.error && (
        <StateMessage variant="error" title="Profitability data could not be loaded.">
          {resource.error}
        </StateMessage>
      )}
      {result && (
        <>
          <DataQualityNotice
            warnings={warnings}
          />
          <div className="metrics-grid">
            <MetricCard
              label="Recorded revenue"
              value={formatCurrency(result.summary.matched_product_revenue)}
              detail="Matched BillItems.Total"
            />
            <MetricCard
              label="Recorded item profit"
              value={formatCurrency(result.summary.recorded_item_profit)}
              detail="Matched BillItems.Profit"
            />
            <MetricCard
              label="Recorded margin"
              value={
                result.summary.recorded_margin_percent === null
                  ? "—"
                  : `${result.summary.recorded_margin_percent}%`
              }
              detail="Calculated by the backend"
            />
            <MetricCard
              label="Matched lines"
              value={formatCount(result.summary.line_count)}
              detail="Within selected date range"
            />
            <MetricCard
              label="Profitable / loss lines"
              value={`${formatCount(result.summary.profitable_line_count)} / ${formatCount(result.summary.loss_line_count)}`}
              detail="Using recorded item profit"
            />
          </div>

          <form className="analytics-query-controls" onSubmit={applyFilters}>
            <label>
              <span>Category</span>
              <input
                value={categoryDraft}
                onChange={(event) => setCategoryDraft(event.target.value)}
                placeholder="Exact category"
              />
            </label>
            <label>
              <span>Product</span>
              <input
                value={itemDraft}
                onChange={(event) => setItemDraft(event.target.value)}
                placeholder="Exact article name"
              />
            </label>
            <Button type="submit" variant="outline" size="sm">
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
          </form>

          <section className="overview-table-section">
            <SectionHeader
              title="Product profitability"
              description={`${formatCount(result.total)} product variants`}
            />
            <DataTable
              columns={columns}
              data={result.products}
              rowKey={(row) => `${row.category}-${row.item}-${row.shade}`}
              emptyMessage="No matched product lines are available for this date range and filter."
            />
            {result.total > 100 && (
              <div className="transaction-server-pagination">
                <span>
                  Showing {formatCount(offset + 1)}–
                  {formatCount(Math.min(offset + 100, result.total))} of{" "}
                  {formatCount(result.total)}
                </span>
                <div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={offset === 0 || resource.loading}
                    onClick={() => setOffset(Math.max(0, offset - 100))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={offset + 100 >= result.total || resource.loading}
                    onClick={() => setOffset(offset + 100)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
