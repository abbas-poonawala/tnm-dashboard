import { useCallback, useState } from "react";
import StateMessage from "../components/StateMessage";
import { ChevronLeft, ChevronRight } from "lucide-react";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import { useApiResource } from "../hooks/useApiResource";
import { analyticsQualityWarnings, formatCount, formatCurrency, kpiChange } from "../lib/format";
import { formatFullDate, localIsoDate, shiftDate } from "../lib/dates";
import { loadSettings } from "../lib/settings";
import { getOverviewAnalytics, type OverviewAnalytics } from "../services/api";
import { Button } from "../components/ui/button";

type CategoryRow = OverviewAnalytics["category_breakdown"][number];
type ProductRow = OverviewAnalytics["top_products"][number];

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
  const today = localIsoDate(new Date()); // today's date

  const [selectedDate, setSelectedDate] = useState(today); // selected date, default is today
  const [marginTarget] = useState(() => loadSettings().marginTarget); // margin target from settings
  
  const fetchDay = useCallback(
    () =>
      getOverviewAnalytics({
        start_date: selectedDate,
        end_date: selectedDate,
      }),
    [selectedDate]
  ); // fetching overview analytics for the selected date
  
  const resource = useApiResource(`analytics-day:${selectedDate}`, fetchDay); // resource for the selected date's analytics
  const [comparisonDirection, setComparisonDirection] = useState<"previous" | "next">("previous"); // state to track whether the comparison is with the previous or next day
  const comparisonDate = shiftDate(selectedDate, comparisonDirection === "previous" ? -1 : 1); // calculate the comparison date based on the selected date and comparison direction. what is comparison direction??? direction is either previous or next. if previous, then comparison date is selected date - 1, if next, then comparison date is selected date + 1
  
  const data =
    resource.data?.date_range.start_date === selectedDate
      ? resource.data
      : null; // if the resource data's date range matches the selected date, then use that data, otherwise set data to null
  const fetchComparisonDay = useCallback(
    () =>
      getOverviewAnalytics({
        start_date: comparisonDate,
        end_date: comparisonDate,
      }),
    [comparisonDate]
  ); // fetching overview analytics for the comparison date

  const comparisonResource = useApiResource(`analytics-day:${comparisonDate}`, fetchComparisonDay); // resource for the comparison date's analytics
  
  const comparisonData = comparisonResource.data?.date_range.start_date === comparisonDate &&
    comparisonResource.data?.date_range.end_date === comparisonDate
    ? comparisonResource.data
    : null; // if the comparison resource data's date range matches the comparison date, then use that data, otherwise set comparisonData to null
  
  const displayDate = formatFullDate(selectedDate); // format the selected date for display
  
  const profitPerBill = data && data.metrics.bill_count > 0
    ? Number(data.metrics.recorded_item_profit) / data.metrics.bill_count
    : null; // calculate profit per bill if data is available and bill count is greater than 0, otherwise set to null

  const grossMargin = data && Number(data.metrics.matched_product_revenue) > 0
    ? (Number(data.metrics.recorded_item_profit) / Number(data.metrics.matched_product_revenue)) * 100
    : null; // calculate gross margin if data is available and matched product revenue is greater than 0, otherwise set to null

  const comparisonProfitPerBill = comparisonData && comparisonData.metrics.bill_count > 0
    ? Number(comparisonData.metrics.recorded_item_profit) / comparisonData.metrics.bill_count
    : null; // calculate comparison profit per bill if comparison data is available and bill count is greater than 0, otherwise set to null

  const comparisonGrossMargin = comparisonData && Number(comparisonData.metrics.matched_product_revenue) > 0
    ? (Number(comparisonData.metrics.recorded_item_profit) / Number(comparisonData.metrics.matched_product_revenue)) * 100
    : null; // calculate comparison gross margin if comparison data is available and matched product revenue is greater than 0, otherwise set to null

    /* DIFFERENCE BETWEEN grossMargin and comparisonGrossMargin is that grossMargin is calculated using data.metrics, while comparisonGrossMargin is calculated using comparisonData.metrics. The same applies to profitPerBill and comparisonProfitPerBill. */

  const comparisonLabel = comparisonDirection === "previous" ? "previous day" : "next day"; // label for the comparison, either "previous day" or "next day" based on the comparison direction
  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">BUSINESS PERFORMANCE</p>
          <h2>Per Day View</h2>
          <p>Review sales and product performance one day at a time.</p>
        </div>
      </div>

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
              <select
                value={comparisonDirection}
                onChange={(event) => {
                  setComparisonDirection(event.target.value as "previous" | "next");
                }}
                >
                <option value="previous">Previous day</option>
                <option value="next">Next day</option>
              </select>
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

      {resource.loading && !data && (
        <StateMessage variant="loading">
          Loading this day’s analytics...
        </StateMessage>
      )}
      {resource.error && (
        <StateMessage variant="error" title="Daily analytics could not be loaded.">
          {resource.error}
        </StateMessage>
      )}

      {data && (
        <>
          <DataQualityNotice
            warnings={analyticsQualityWarnings(data.data_quality)}
          />

          <div className="metrics-grid">
            <MetricCard
              label="Collected revenue"
              value={formatCurrency(data.metrics.collected_revenue)}
              detail="Bills.Final Total"
              {...kpiChange(data.metrics.collected_revenue, comparisonData?.metrics.collected_revenue, comparisonLabel)} 
            />
            <MetricCard
              label="Matched product revenue"
              value={formatCurrency(data.metrics.matched_product_revenue)}
              detail="Recorded BillItems.Total"
              {...kpiChange(data.metrics.matched_product_revenue, comparisonData?.metrics.matched_product_revenue, comparisonLabel)}
            />
            <MetricCard
              label="Recorded item profit"
              value={formatCurrency(data.metrics.recorded_item_profit)}
              detail="BillItems.Profit"
              {...kpiChange(data.metrics.recorded_item_profit, comparisonData?.metrics.recorded_item_profit, comparisonLabel)}
            />
            <MetricCard
              label="Bills"
              value={formatCount(data.metrics.bill_count)}
              detail= "Recorded bills"
              {...kpiChange(data.metrics.bill_count, comparisonData?.metrics.bill_count, comparisonLabel)}
            />
            <MetricCard
              label="Average collected bill"
              value={formatCurrency(data.metrics.average_collected_bill_value)}
              detail="Bills.Final Total ÷ bills"
              {...kpiChange(data.metrics.average_collected_bill_value, comparisonData?.metrics.average_collected_bill_value, comparisonLabel)}
            />
            <MetricCard label="Units sold" value={formatCount(data.metrics.units_sold)} 
            detail="Matched BillItems.Qty" 
            {...kpiChange(data.metrics.units_sold, comparisonData?.metrics.units_sold, comparisonLabel)}
            />
            <MetricCard label="Items per bill" value={Number(data.metrics.items_per_bill).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 
            detail="Matched BillItems.Total ÷ bills"
            {...kpiChange(data.metrics.items_per_bill, comparisonData?.metrics.items_per_bill, comparisonLabel)}
            />
            <MetricCard
              label="Profit per bill"
              value={profitPerBill === null ? "—" : formatCurrency(profitPerBill)}
              detail="Recorded profit ÷ bills"
              {...kpiChange(profitPerBill, comparisonProfitPerBill, comparisonLabel)}
            />
            <MetricCard
              label="Gross margin"
              value={grossMargin === null ? "—" : `${grossMargin.toFixed(2)}%`}
              detail={`Target: ${marginTarget}%`}
              {...kpiChange(grossMargin, comparisonGrossMargin, comparisonLabel)}
            />
          </div>

          {data.metrics.bill_count === 0 && (
            <StateMessage variant="empty">
              No sales recorded on this day.
            </StateMessage>
          )}

          <section className="overview-table-section">
            <SectionHeader title="Sales by category" />
            <DataTable
              columns={categoryColumns}
              data={data.category_breakdown}
              rowKey={(row) => row.category}
              emptyMessage="No category sales for this day."
            />
          </section>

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
        </>
      )}
    </div>
  );
}

