import PageIntro from "../components/PageIntro";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import OverviewMetrics from "../components/overview/OverviewMetrics";
import OverviewTables from "../components/overview/OverviewTables";
import TargetsPanel from "../components/overview/TargetsPanel";
import AlertsPanel from "../components/overview/AlertsPanel";
import ChartSkeleton from "../components/charts/ChartSkeleton";
import SectionHeader from "../components/SectionHeader";
import PageTabs, { TabPanel } from "../components/PageTabs";
import StateMessage from "../components/StateMessage";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useCatalogue } from "../context/CatalogueContext";
import { useApiResource } from "../hooks/useApiResource";
import { analyticsQualityWarnings } from "../lib/format";
import { getPreviousRange } from "../lib/dates";
import { getOperationsStatus, getOverviewAnalytics, getRestockingData } from "../services/api";

const OverviewRevenueChart = lazy(() => import("../components/charts/OverviewRevenueChart"));

type Greeting = { title: string; subtitle: string };

const TABS = [
  { id: "performance", label: "Performance" },
  { id: "targets", label: "Targets" },
  { id: "alerts", label: "Alerts" },
  { id: "details", label: "Details" },
] as const;

type OverviewTab = (typeof TABS)[number]["id"];

function getGreeting(hour: number): Greeting {
  if (hour >= 5 && hour < 9) return { title: "Good morning.", subtitle: "A fresh start to the day" };
  if (hour >= 9 && hour < 12) return { title: "Morning.", subtitle: "The day's picking up" };
  if (hour >= 12 && hour < 14) return { title: "Good afternoon.", subtitle: "Halfway through the day" };
  if (hour >= 14 && hour < 17) return { title: "Afternoon.", subtitle: "The day is in full swing" };
  if (hour >= 17 && hour < 20) return { title: "Good evening.", subtitle: "The evening rush is here" };
  if (hour >= 20 && hour < 23) return { title: "Evening.", subtitle: "Wrapping up the day" };
  return { title: "Working late?", subtitle: "A quieter moment at the store" };
}

export default function Overview() {
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());
  const [activeTab, setActiveTab] = useState<OverviewTab>("performance");
  const greeting = useMemo(() => getGreeting(currentHour), [currentHour]);
  const { products, loading: catalogueLoading, error: catalogueError } = useCatalogue();
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const previousRange = useMemo(() => getPreviousRange(range), [range]);

  const overviewResource = useApiResource(
    `analytics-overview:${rangeKey}`,
    useCallback(() => getOverviewAnalytics(range), [range])
  );
  const previousOverviewResource = useApiResource(
    `analytics-overview-previous:${rangeKey}`,
    useCallback(
      () => previousRange ? getOverviewAnalytics(previousRange) : Promise.resolve(null),
      [previousRange]
    ),
    previousRange !== null
  );
  const restockingResource = useApiResource(
    "restocking-alert-count",
    useCallback(() => getRestockingData({ limit: 1 }), [])
  );
  const operationsResource = useApiResource(
    `operations-status:${rangeKey}`,
    useCallback(() => getOperationsStatus(range), [range])
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => setCurrentHour(new Date().getHours()), 60_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const overview = overviewResource.data;
  const zeroStockCount = products.filter((product) => product.hook_stock === 0).length;
  const warnings = overview ? analyticsQualityWarnings(overview.data_quality) : [];

  return (
    <div className="overview-page">
      <PageIntro>
        <div>
          <p className="eyebrow">YOUR BUSINESS, AT A GLANCE</p>
          <h2>{greeting.title}</h2>
          <p className="greeting-subtitle">{greeting.subtitle}</p>
          <p>
            <ContextualQuip
              trigger={overviewResource.error || restockingResource.error || operationsResource.error || catalogueError ? "apiError" : "overviewLowStock"}
              active={Boolean(overviewResource.error || restockingResource.error || operationsResource.error || catalogueError || zeroStockCount > 0)}
            />
          </p>
        </div>
      </PageIntro>

      <SectionHeader
        title="Business performance"
        description="Sales and profit from uniquely matched bills and recorded item values"
      />
      <DataQualityNotice warnings={warnings} />

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Business overview views"
        idPrefix="overview"
      />

      {overviewResource.loading && <StateMessage variant="loading">Loading sales analytics...</StateMessage>}
      {overviewResource.error && (
        <StateMessage variant="error" title="Could not load sales analytics.">{overviewResource.error}</StateMessage>
      )}
      {previousOverviewResource.error && (
        <StateMessage variant="error" title="Could not load previous-period comparison.">{previousOverviewResource.error}</StateMessage>
      )}

      {overview && (
        <>
          <TabPanel
            id="overview-panel-performance"
            labelledBy="overview-tab-performance"
            active={activeTab === "performance"}
          >
          <OverviewMetrics
            overview={overview}
            previousOverview={previousOverviewResource.data}
            products={products}
            catalogueLoading={catalogueLoading}
            restockingTotal={restockingResource.data?.total}
            restockingLoading={restockingResource.loading}
          />
          {restockingResource.error && (
            <StateMessage variant="error" title="Could not load stock alert count.">{restockingResource.error}</StateMessage>
          )}
          <TargetsPanel key={`targets-${rangeKey}`} resource={operationsResource} />
          <AlertsPanel key={`alerts-${rangeKey}`} resource={operationsResource} />

          <section className="overview-table-section">
            <SectionHeader
              title="Daily performance"
              description="Collected revenue and recorded item profit"
            />
            {overview.daily_trend.length > 0 ? (
              <Suspense fallback={<ChartSkeleton />}>
                <OverviewRevenueChart
                  rows={overview.daily_trend}
                  totalRevenue={overview.metrics.collected_revenue}
                  excludedCount={0}
                />
              </Suspense>
            ) : (
              <p className="data-message">No sales data is available for this date range.</p>
            )}
          </section>
          </TabPanel>

          <TabPanel
            id="overview-panel-targets"
            labelledBy="overview-tab-targets"
            active={activeTab === "targets"}
          >
            <TargetsPanel key={`targets-${rangeKey}`} resource={operationsResource} />
          </TabPanel>

          <TabPanel
            id="overview-panel-alerts"
            labelledBy="overview-tab-alerts"
            active={activeTab === "alerts"}
          >
            <AlertsPanel key={`alerts-${rangeKey}`} resource={operationsResource} />
          </TabPanel>

          <TabPanel
            id="overview-panel-details"
            labelledBy="overview-tab-details"
            active={activeTab === "details"}
          >
          <OverviewTables
            overview={overview}
            products={products}
            catalogueLoading={catalogueLoading}
            catalogueError={catalogueError}
          />
          </TabPanel>
        </>
      )}
    </div>
  );
}
