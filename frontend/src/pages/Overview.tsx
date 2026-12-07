
import { useCallback, useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import DataQualityNotice from "../components/DataQualityNotice";
import ContextualQuip from "../components/ContextualQuip";
import DataTable, { type TableColumn } from "../components/DataTable";
import FilterToolbar from "../components/FilterToolbar";
import MetricCard from "../components/MetricCard";
import SectionHeader from "../components/SectionHeader";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useCatalogue } from "../context/CatalogueContext";
import { useApiResource } from "../hooks/useApiResource";
import {
  analyticsQualityWarnings,
  formatCount,
  formatCurrency,
} from "../lib/format";
import { dateLabel, localIsoDate } from "../lib/dates";
import { getOverviewAnalytics, getRestockingData, type OverviewAnalytics, type Product, } from "../services/api";

type Greeting = { title: string; subtitle: string; };

function kpiChange(
  current: string | number | null,
  previous: string | number | null | undefined
) {
  if (current === null || previous === null || previous === undefined) {
    return {
      trend: "No comparison available",
      trendDirection: "neutral" as const,
    };
  }
  const currentValue = Number(current);
  const previousValue = Number(previous);
  if (!Number.isFinite(currentValue) || !Number.isFinite(previousValue)) {
    return {
      trend: "No comparison available",
      trendDirection: "neutral" as const,
    };
  }
  if (previousValue === 0) {
    return {
      trend: "No previous-period baseline",
      trendDirection: "neutral" as const,
    };
  }
  const change = ((currentValue - previousValue) / Math.abs(previousValue)) * 100;
  return {
    trend: `${change > 0 ? "+" : ""}${change.toFixed(1)}% vs previous`,
    trendDirection:
      change > 0 ? ("up" as const) : change < 0 ? ("down" as const) : ("neutral" as const),
  };
}

function getPreviousRange(range: { start_date?: string; end_date?: string }) {
  if (!range.start_date || !range.end_date) return null;
  const [startYear, startMonth, startDay] = range.start_date.split("-").map(Number);
  const [endYear, endMonth, endDay] = range.end_date.split("-").map(Number);
  const start = new Date(startYear, startMonth - 1, startDay);
  const end = new Date(endYear, endMonth - 1, endDay);
  const length = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const previousEnd = new Date(start);
  previousEnd.setDate(previousEnd.getDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setDate(previousStart.getDate() - length + 1);
  return {
    start_date: localIsoDate(previousStart),
    end_date: localIsoDate(previousEnd),
  };
}

function getGreeting(hour: number): Greeting {
  if (hour >= 5 && hour < 9) {
    return {
      title: "Good morning.",
      subtitle: "A fresh start to the day",
    };
  }

  if (hour >= 9 && hour < 12) {
    return {
      title: "Morning.",
      subtitle: "The day's picking up",
    };
  }

  if (hour >= 12 && hour < 14) {
    return {
      title: "Good afternoon.",
      subtitle: "Halfway through the day",
    };
  }

  if (hour >= 14 && hour < 17) {
    return {
      title: "Afternoon.",
      subtitle: "The day is in full swing",
    };
  }

  if (hour >= 17 && hour < 20) {
    return {
      title: "Good evening.",
      subtitle: "The evening rush is here",
    };
  }

  if (hour >= 20 && hour < 23) {
    return {
      title: "Evening.",
      subtitle: "Wrapping up the day",
    };
  }

  return {
    title: "Working late?",
    subtitle: "A quieter moment at the store",
  };
}

export default function Overview() {
  const [currentHour, setCurrentHour] = useState(
    () => new Date().getHours()
  );
  const [search, setSearch] = useState("");

  const greeting = useMemo(
    () => getGreeting(currentHour),
    [currentHour]
  );

  const {
    products,
    loading: catalogueLoading,
    error: catalogueError,
  } = useCatalogue();

  const { range, key: rangeKey } = useAnalyticsDateRange();
  const previousRange = useMemo(() => getPreviousRange(range), [range]);

  const fetchOverview = useCallback(
    () => getOverviewAnalytics(range),
    [range]
  );

  const overviewResource = useApiResource(
    `analytics-overview:${rangeKey}`,
    fetchOverview
  );
  const fetchPreviousOverview = useCallback(
    () =>
      previousRange
        ? getOverviewAnalytics(previousRange)
        : Promise.resolve(null),
    [previousRange]
  );
  const previousOverviewResource = useApiResource(
    `analytics-overview-previous:${rangeKey}`,
    fetchPreviousOverview,
    previousRange !== null
  );

  const overview = overviewResource.data;
  const previousOverview = previousOverviewResource.data;

  const overviewWarnings = overview
    ? analyticsQualityWarnings(overview.data_quality)
    : [];

  const zeroStockCount = products.filter(
    (product) => product.hook_stock === 0
  ).length;

  const fetchRestockingCount = useCallback(
    () => getRestockingData({ limit: 1 }),
    []
  );

  const restockingResource = useApiResource(
    "restocking-alert-count",
    fetchRestockingCount
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60_000);

    return () => window.clearInterval(intervalId);
  }, []);

  const chartData = useMemo(
    () =>
      overview?.daily_trend.map((row) => ({
        ...row,
        collected_revenue: Number(row.collected_revenue),
        recorded_item_profit: Number(row.recorded_item_profit),
      })) ?? [],
    [overview]
  );

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return products;

    return products.filter((product) =>
      `${product.item} ${product.shade} ${product.barcode ?? ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [products, search]);

  const stockColumns: TableColumn<Product>[] = [
    { key: "item", label: "Item" },
    { key: "shade", label: "Shade / Variant" },
    {
      key: "hook_stock",
      label: "Hook stock",
      align: "right",
      render: (value) =>
        value == null ? "—" : value.toLocaleString("en-IN"),
    },
    {
      key: "upind",
      label: "UpIND",
      align: "right",
      render: (value) =>
        value == null ? "—" : value.toLocaleString("en-IN"),
    },
    {
      key: "uppack",
      label: "UpPACK",
      align: "right",
      render: (value) =>
        value == null ? "—" : value.toLocaleString("en-IN"),
    },
    {
      key: "hook_bhiwandi",
      label: "Bhiwandi",
      align: "right",
      render: (value) =>
        value == null ? "—" : value.toLocaleString("en-IN"),
    },
  ];

  const categoryColumns: TableColumn<
    OverviewAnalytics["category_breakdown"][number]
  >[] = [
    { key: "category", label: "Category" },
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

  const topProductColumns: TableColumn<
    OverviewAnalytics["top_products"][number]
  >[] = [
    { key: "category", label: "Category" },
    { key: "item", label: "Product" },
    { key: "shade", label: "Shade / Variant" },
    {
      key: "matched_product_revenue",
      label: "Recorded revenue",
      align: "right",
      render: (value) => formatCurrency(value as string),
    },
    {
      key: "recorded_item_profit",
      label: "Recorded profit",
      align: "right",
      render: (value) => formatCurrency(value as string),
    },
    {
      key: "quantity_sold",
      label: "Qty sold",
      align: "right",
      render: (value) => formatCount(value as string),
    },
  ];

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">YOUR BUSINESS, AT A GLANCE</p>

          <h2>{greeting.title}</h2>

          <p className="greeting-subtitle">
            {greeting.subtitle}
          </p>

          <p>
            <ContextualQuip
              trigger={
                overviewResource.error ||
                restockingResource.error ||
                catalogueError
                  ? "apiError"
                  : "overviewLowStock"
              }
              active={Boolean(
                overviewResource.error ||
                  restockingResource.error ||
                  catalogueError ||
                  zeroStockCount > 0
              )}
            />
          </p>
        </div>
      </div>

      <SectionHeader
        title="Business performance"
        description="Sales and profit from uniquely matched bills and recorded item values"
      />

      {overviewResource.loading && (
        <p className="data-message" role="status">
          Loading sales analytics...
        </p>
      )}

      {overviewResource.error && (
        <div className="data-error" role="alert">
          <p>Sales analytics could not be loaded.</p>
          <p>{overviewResource.error}</p>
        </div>
      )}
      {previousOverviewResource.error && (
        <div className="data-error" role="alert">
          <p>Previous-period comparison could not be loaded.</p>
          <p>{previousOverviewResource.error}</p>
        </div>
      )}

      {overview && (
        <>
          <div className="metrics-grid">
            <MetricCard
              label="Collected revenue"
              value={formatCurrency(overview.metrics.collected_revenue)}
              detail="Bills.Final Total"
              {...kpiChange(
                overview.metrics.collected_revenue,
                previousOverview?.metrics.collected_revenue
              )}
            />
            <MetricCard
              label="Matched product revenue"
              value={formatCurrency(overview.metrics.matched_product_revenue)}
              detail="Recorded BillItems.Total"
              {...kpiChange(
                overview.metrics.matched_product_revenue,
                previousOverview?.metrics.matched_product_revenue
              )}
            />
            <MetricCard
              label="Recorded item profit"
              value={formatCurrency(overview.metrics.recorded_item_profit)}
              detail="BillItems.Profit; historical values"
              {...kpiChange(
                overview.metrics.recorded_item_profit,
                previousOverview?.metrics.recorded_item_profit
              )}
            />
            <MetricCard
              label="Bills"
              value={formatCount(overview.metrics.bill_count)}
              detail="Within selected date range"
              {...kpiChange(
                overview.metrics.bill_count,
                previousOverview?.metrics.bill_count
              )}
            />
            <MetricCard
              label="Average collected bill"
              value={formatCurrency(
                overview.metrics.average_collected_bill_value
              )}
              detail="Collected revenue per bill"
              {...kpiChange(
                overview.metrics.average_collected_bill_value,
                previousOverview?.metrics.average_collected_bill_value
              )}
            />
            <MetricCard
              label="Units sold"
              value={formatCount(overview.metrics.units_sold)}
              detail="Matched BillItems.Qty"
              {...kpiChange(overview.metrics.units_sold, previousOverview?.metrics.units_sold)}
            />
            <MetricCard
              label="Items per bill"
              value={Number(overview.metrics.items_per_bill).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              detail="Matched units divided by bills"
              {...kpiChange(overview.metrics.items_per_bill, previousOverview?.metrics.items_per_bill)}
            />
            <MetricCard
              label="Product records"
              value={
                catalogueLoading
                  ? "—"
                  : formatCount(products.length)
              }
              detail="Registered Hooks catalogue"
            />
            <MetricCard
              label="Stock alerts"
              value={
                restockingResource.loading
                  ? "—"
                  : formatCount(restockingResource.data?.total)
              }
              detail="Products with an Alerts value"
            />
          </div>

          {restockingResource.error && (
            <div className="data-error" role="alert">
              <p>Stock alert count could not be loaded.</p>
              <p>{restockingResource.error}</p>
            </div>
          )}

          <section className="overview-table-section">
            <SectionHeader
              title="Daily performance"
              description="Collected revenue and recorded item profit"
            />
            <DataQualityNotice warnings={overviewWarnings} />

            {chartData.length > 0 ? (
              <div className="analytics-chart">
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={chartData}>
                    <CartesianGrid
                      stroke="var(--border-subtle)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      tickFormatter={dateLabel}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      tickFormatter={(value: number) =>
                        `₹${value.toLocaleString("en-IN")}`
                      }
                      tickLine={false}
                      axisLine={false}
                      width={86}
                    />
                    <Tooltip
                      labelFormatter={(value) => dateLabel(String(value))}
                      formatter={(value) => [
                        formatCurrency(
                          typeof value === "number"
                            ? value
                            : String(value)
                        ),
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="collected_revenue"
                      name="Collected revenue"
                      stroke="var(--chart-1)"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="recorded_item_profit"
                      name="Recorded item profit"
                      stroke="var(--color-amber)"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="data-message">
                No sales data is available for this date range.
              </p>
            )}
          </section>

          <section className="overview-table-section">
            <SectionHeader title="Category breakdown" />
            <DataTable
              columns={categoryColumns}
              data={overview.category_breakdown}
              rowKey={(row) => row.category}
              emptyMessage="No category sales are available for this date range."
            />
          </section>

          <section className="overview-table-section">
            <SectionHeader
              title="Top-performing products"
              description="Ranked by recorded product revenue"
            />
            <DataTable
              columns={topProductColumns}
              data={overview.top_products}
              rowKey={(row) =>
                `${row.category}-${row.item}-${row.shade}`
              }
              emptyMessage="No matched product sales are available for this date range."
            />
          </section>
        </>
      )}

      <section className="overview-table-section">
        <SectionHeader
          title="Stock snapshot"
          description="Live inventory data from the Hooks workbook"
        />

        <FilterToolbar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search items, shades or barcodes..."
        />

        {catalogueLoading && (
          <p className="data-message" role="status">
            Loading inventory...
          </p>
        )}

        {catalogueError && (
          <div className="data-error" role="alert">
            <p>Couldn't load inventory data.</p>
            <p>{catalogueError}</p>
          </div>
        )}

        {!catalogueLoading && !catalogueError && (
          <DataTable
            columns={stockColumns}
            data={filteredProducts}
            rowKey={(product) =>
              `${product.item}-${product.shade}`
            }
            emptyMessage="No matching products"
          />
        )}

        {!catalogueLoading && !catalogueError && (
          <p className="data-message">
            Showing {formatCount(filteredProducts.length)} of{" "}
            {formatCount(products.length)} product records
          </p>
        )}
      </section>
    </div>
  );
}
