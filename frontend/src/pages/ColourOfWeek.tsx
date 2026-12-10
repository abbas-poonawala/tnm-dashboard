import { useCallback } from "react";
import { Palette, RefreshCw } from "lucide-react";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import MetricGrid from "../components/MetricGrid";
import MetricCard from "../components/MetricCard";
import PageIntro from "../components/PageIntro";
import SectionHeader from "../components/SectionHeader";
import StateMessage from "../components/StateMessage";
import { Button } from "../components/ui/button";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useApiResource } from "../hooks/useApiResource";
import { formatCount, formatCurrency, formatItemShade } from "../lib/format";
import {
  getColourOfWeek,
  type ColourOfWeekResponse,
  type ColourOfWeekRow,
} from "../services/api";

function formatPercent(value: string | number | null): string {
  if (value === null || value === "") return "—";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`
    : "—";
}

function qualityWarnings(result: ColourOfWeekResponse): string[] {
  const labels: Array<[keyof ColourOfWeekResponse["data_quality"], string]> = [
    ["unmatched_catalog_item_rows", "Tagged items not matched to the catalogue"],
    ["invalid_product_total_rows", "Tagged items with invalid recorded revenue"],
    ["invalid_recorded_profit_rows", "Tagged items with invalid recorded profit"],
    ["invalid_quantity_rows", "Tagged items with invalid quantities"],
  ];
  return labels
    .filter(([key]) => result.data_quality[key] > 0)
    .map(([key, label]) => `${label}: ${formatCount(result.data_quality[key])}.`);
}

const columns: TableColumn<ColourOfWeekRow>[] = [
  {
    key: "item",
    label: "Item / shade",
    render: (_value, row) => formatItemShade(row.item, row.shade),
  },
  { key: "category", label: "Category" },
  {
    key: "quantity_sold",
    label: "Units",
    align: "right",
    render: (value) => formatCount(value),
  },
  {
    key: "matched_product_revenue",
    label: "Revenue",
    align: "right",
    render: (value) => formatCurrency(value),
  },
  {
    key: "recorded_item_profit",
    label: "Profit",
    align: "right",
    render: (value) => formatCurrency(value),
  },
  {
    key: "recorded_margin_percent",
    label: "Margin",
    align: "right",
    render: (value) => formatPercent(value),
  },
  {
    key: "bill_count",
    label: "Bills",
    align: "right",
    render: (value) => formatCount(value),
  },
];

export default function ColourOfWeek() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const resource = useApiResource(
    `colour-of-the-week:${rangeKey}`,
    useCallback(() => getColourOfWeek(range), [range]),
  );
  const result = resource.data;
  const leading = result?.colours[0];

  return (
    <div className="overview-page colour-of-week-page">
      <PageIntro>
        <div>
          <p className="eyebrow">SALES / WEEKLY COLOUR PROMOTION</p>
          <h2>Colour of the Week</h2>
          <p>
            Track sales tagged with the weekly colour promotion and see which
            item and shade combinations are driving the result.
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

      {resource.loading && <StateMessage variant="loading">Loading Colour of the Week sales...</StateMessage>}
      {resource.error && (
        <StateMessage variant="error" title="Could not load Colour of the Week sales.">
          {resource.error}
        </StateMessage>
      )}

      {result && (
        <>
          <p className="colour-week-source-note">
            Includes BillItems where Reason of Change is “{result.reason}”.
            Matching ignores case and extra spaces.
          </p>
          <DataQualityNotice warnings={qualityWarnings(result)} />

          {leading && result.summary.line_count > 0 && (
            <section className="colour-week-highlight" aria-labelledby="colour-week-highlight-title">
              <div className="colour-week-mark" aria-hidden="true">
                <Palette size={24} />
              </div>
              <div className="colour-week-highlight-copy">
                <p className="eyebrow">TOP TAGGED COLOUR BY REVENUE</p>
                <h3 id="colour-week-highlight-title">{formatItemShade(leading.item, leading.shade)}</h3>
                <p>
                  {leading.category} · {formatCurrency(leading.matched_product_revenue)} from{" "}
                  {formatCount(leading.quantity_sold)} units across {formatCount(leading.bill_count)} bills.
                </p>
              </div>
              <div className="colour-week-highlight-stat">
                <span>Share of matched revenue</span>
                <strong>{formatPercent(result.summary.revenue_share_percent)}</strong>
              </div>
            </section>
          )}

          <MetricGrid>
            <MetricCard
              label="Tagged revenue"
              value={formatCurrency(result.summary.matched_product_revenue)}
              detail={`${formatPercent(result.summary.revenue_share_percent)} of matched product revenue`}
            />
            <MetricCard
              label="Units sold"
              value={formatCount(result.summary.units_sold)}
              detail={`${formatCount(result.summary.line_count)} tagged sales lines`}
            />
            <MetricCard
              label="Recorded profit"
              value={formatCurrency(result.summary.recorded_item_profit)}
              detail={`${formatPercent(result.summary.recorded_margin_percent)} recorded margin`}
            />
            <MetricCard
              label="Bills"
              value={formatCount(result.summary.bill_count)}
              detail="Distinct bills with a tagged line"
            />
            <MetricCard
              label="Item / shade variants"
              value={formatCount(result.summary.variant_count)}
              detail="Unique tagged combinations"
            />
            <MetricCard
              label="Average tagged bill"
              value={formatCurrency(result.summary.average_revenue_per_bill)}
              detail="Tagged revenue per distinct bill"
            />
          </MetricGrid>

          <section className="colour-week-table-section">
            <SectionHeader
              title="Tagged colours"
              description="Ranked by recorded revenue in the selected date range"
            />
            {result.summary.line_count === 0 ? (
              <StateMessage variant="empty">
                No Colour of the Week sales are tagged in this date range.
              </StateMessage>
            ) : (
              <DataTable
                columns={columns}
                data={result.colours}
                rowKey={(row) => `${row.category}:${row.item}:${row.shade}`}
                emptyMessage="No tagged colour sales in this date range."
                initialSorting={[{ id: "matched_product_revenue", desc: true }]}
                exportFileName="colour-of-the-week.csv"
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
