import PageIntro from "../components/PageIntro";
import MetricGrid from "../components/MetricGrid";
import { useCallback, useState } from "react";
import StateMessage from "../components/StateMessage";
import { ChevronLeft, ChevronRight } from "lucide-react";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import PageTabs, { TabPanel } from "../components/PageTabs";
import { useApiResource } from "../hooks/useApiResource";
import {
  analyticsQualityWarnings,
  formatCount,
  formatCurrency,
} from "../lib/format";
import { formatFullDate, localIsoDate, shiftDate } from "../lib/dates";
import { loadSettings } from "../lib/settings";
import { getOverviewAnalytics, type OverviewAnalytics } from "../services/api";
import { Button } from "../components/ui/button";

type CategoryRow = OverviewAnalytics["category_breakdown"][number];
type ProductRow = OverviewAnalytics["top_products"][number];

const TABS = [
  { id: "summary", label: "Summary" },
  { id: "categories", label: "Categories" },
  { id: "products", label: "Top products" },
] as const;

type DayViewTab = (typeof TABS)[number]["id"];

const categoryColumns: TableColumn<CategoryRow>[] = [
  { key: "category", label: "Category" },
  {
    key: "matched_product_revenue",
    label: "Product revenue",
    align: "right",
    render: (value) => formatCurrency(String(value)),
  },
  {
    key: "recorded_item_profit",
    label: "Recorded item profit",
    align: "right",
    render: (value) => formatCurrency(String(value)),
  },
  {
    key: "bill_count",
    label: "Bills",
    align: "right",
    render: (value) => formatCount(value as number),
  },
];

const productColumns: TableColumn<ProductRow>[] = [
  { key: "item", label: "Product" },
  { key: "shade", label: "Shade / Variant" },
  {
    key: "matched_product_revenue",
    label: "Product revenue",
    align: "right",
    render: (value) => formatCurrency(String(value)),
  },
  {
    key: "quantity_sold",
    label: "Qty sold",
    align: "right",
    render: (value) => formatCount(String(value)),
  },
  {
    key: "bill_count",
    label: "Bills",
    align: "right",
    render: (value) => formatCount(value as number),
  },
];

export default function DayView() {
  const today = localIsoDate(new Date());
  const [selectedDate, setSelectedDate] = useState(today);
  const [marginTarget] = useState(() => loadSettings().marginTarget);
  const [activeTab, setActiveTab] = useState<DayViewTab>("summary");
  const fetchDay = useCallback(
    () =>
      getOverviewAnalytics({
        start_date: selectedDate,
        end_date: selectedDate,
      }),
    [selectedDate]
  );
  const resource = useApiResource(`analytics-day:${selectedDate}`, fetchDay);
  const data =
    resource.data?.date_range.start_date === selectedDate
      ? resource.data
      : null;
  const displayDate = formatFullDate(selectedDate);
  const profitPerBill = data && data.metrics.bill_count > 0
    ? Number(data.metrics.recorded_item_profit) / data.metrics.bill_count
    : null;
  const grossMargin = data && Number(data.metrics.matched_product_revenue) > 0
    ? (Number(data.metrics.recorded_item_profit) / Number(data.metrics.matched_product_revenue)) * 100
    : null;

  return (
    <div className="overview-page">
      <PageIntro>
        <div>
          <p className="eyebrow">BUSINESS PERFORMANCE</p>
          <h2>Day view</h2>
          <p>Review sales and product performance one day at a time.</p>
        </div>
      </PageIntro>

      <section className="overview-table-section">
        <SectionHeader
          title={displayDate}
          description="Choose a date or move through days."
          action={
            <div className="day-navigation">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedDate((date) => shiftDate(date, -1))}
                aria-label="Previous day"
              >
                <ChevronLeft aria-hidden="true" />
                Previous day
              </Button>
              <input
                type="date"
                aria-label="Select day"
                value={selectedDate}
                max={today}
                onChange={(event) => {
                  if (event.target.value) setSelectedDate(event.target.value);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedDate((date) => shiftDate(date, 1))}
                disabled={selectedDate >= today}
                aria-label="Next day"
              >
                Next day
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          }
        />
      </section>

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Day views"
        idPrefix="day"
      />

      {resource.loading && !data && (
        <StateMessage variant="loading">
          Loading this day’s analytics...
        </StateMessage>
      )}
      {resource.error && (
        <StateMessage variant="error" title="Could not load daily analytics.">
          {resource.error}
        </StateMessage>
      )}

      {data && (
        <>
          <DataQualityNotice
            warnings={analyticsQualityWarnings(data.data_quality)}
          />

          <TabPanel
            id="day-panel-summary"
            labelledBy="day-tab-summary"
            active={activeTab === "summary"}
          >
          <MetricGrid>
            <MetricCard
              label="Collected revenue"
              value={formatCurrency(data.metrics.collected_revenue)}
              detail="Bills.Final Total"
            />
            <MetricCard
              label="Matched product revenue"
              value={formatCurrency(data.metrics.matched_product_revenue)}
              detail="Recorded BillItems.Total"
            />
            <MetricCard
              label="Recorded item profit"
              value={formatCurrency(data.metrics.recorded_item_profit)}
              detail="Historical BillItems.Profit"
            />
            <MetricCard
              label="Bills"
              value={formatCount(data.metrics.bill_count)}
            />
            <MetricCard
              label="Average collected bill"
              value={formatCurrency(data.metrics.average_collected_bill_value)}
            />
            <MetricCard label="Units sold" value={formatCount(data.metrics.units_sold)} detail="Matched BillItems.Qty" />
            <MetricCard label="Items per bill" value={Number(data.metrics.items_per_bill).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} />
            <MetricCard
              label="Profit per bill"
              value={profitPerBill === null ? "—" : formatCurrency(profitPerBill)}
              detail="Recorded item profit ÷ bills"
            />
            <MetricCard
              label="Gross margin"
              value={grossMargin === null ? "—" : `${grossMargin.toFixed(2)}%`}
              detail={`Target: ${marginTarget}%`}
              trend={grossMargin === null ? "No matched product revenue" : grossMargin >= marginTarget ? "At or above target" : "Below target"}
              trendDirection={grossMargin === null ? "neutral" : grossMargin >= marginTarget ? "up" : "down"}
            />
          </MetricGrid>

          {data.metrics.bill_count === 0 && (
            <StateMessage variant="empty">
              No sales recorded on this day.
            </StateMessage>
          )}
          </TabPanel>

          <TabPanel
            id="day-panel-categories"
            labelledBy="day-tab-categories"
            active={activeTab === "categories"}
          >
          <section className="overview-table-section">
            <SectionHeader title="Sales by category" />
            <DataTable
              columns={categoryColumns}
              data={data.category_breakdown}
              rowKey={(row) => row.category}
              emptyMessage="No category sales for this day."
            />
          </section>
          </TabPanel>

          <TabPanel
            id="day-panel-products"
            labelledBy="day-tab-products"
            active={activeTab === "products"}
          >
          <section className="overview-table-section">
            <SectionHeader
              title="Top products"
              description="Ranked by recorded product revenue"
            />
            <DataTable
              columns={productColumns}
              data={data.top_products}
              rowKey={(row) => `${row.category}-${row.item}-${row.shade}`}
              emptyMessage="No matched product sales for this day."
            />
          </section>
          </TabPanel>
        </>
      )}
    </div>
  );
}

