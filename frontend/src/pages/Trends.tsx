import PageIntro from "../components/PageIntro";
import { useState } from "react";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import FilterBar from "../components/FilterBar";
import StateMessage from "../components/StateMessage";
import TrendSections, { type TrendView } from "../components/trends/TrendSections";
import TrendSummary from "../components/trends/TrendSummary";
import PageTabs, { TabPanel } from "../components/PageTabs";
import { useTrendsData } from "../components/trends/useTrendsData";
import type { TrendsMode } from "../components/trends/trendsData";
import { Button } from "../components/ui/button";
import { loadSettings } from "../lib/settings";

const TABS = [
  { id: "summary", label: "Summary" },
  { id: "sales", label: "Sales" },
  { id: "profit", label: "Profit" },
  { id: "patterns", label: "Patterns" },
  { id: "payments", label: "Payments" },
] as const;

type TrendTab = "summary" | TrendView;

export default function Trends() {
  const [mode, setMode] = useState<TrendsMode>("selected");
  const trends = useTrendsData(mode);
  const [marginTarget, setMarginTarget] = useState(() => loadSettings().marginTarget);
  const [activeTab, setActiveTab] = useState<TrendTab>("summary");
  const hasError = Boolean(trends.resource.error || trends.previousResource.error);

  return (
    <div className="overview-page">
      <PageIntro>
        <div>
          <p className="eyebrow">BUSINESS PERFORMANCE</p>
          <h2>Trends</h2>
          <p>
            {mode === "selected"
              ? "Compare the selected date range with the preceding period of equal length."
              : "Compare this month-to-date with the same elapsed stage last month."}
            <ContextualQuip
              trigger={hasError ? "apiError" : "productsDataIssues"}
              active={hasError || trends.warnings.length > 0}
            />
          </p>
        </div>
        <FilterBar
          filters={
            <>
              <div className="trends-mode-switch" role="group" aria-label="Trends date mode">
                <Button
                  type="button"
                  size="sm"
                  variant={mode === "selected" ? "default" : "ghost"}
                  aria-pressed={mode === "selected"}
                  onClick={() => setMode("selected")}
                >
                  Selected range
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={mode === "mtd" ? "default" : "ghost"}
                  aria-pressed={mode === "mtd"}
                  onClick={() => setMode("mtd")}
                >
                  Month to date
                </Button>
              </div>
              <label>
                <span>Gross margin target (%)</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={marginTarget}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (Number.isFinite(value) && value >= 0 && value <= 100) setMarginTarget(value);
                  }}
                />
              </label>
            </>
          }
        />
      </PageIntro>

      <DataQualityNotice warnings={trends.warnings} />

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Trend views"
        idPrefix="trends"
      />

      {(trends.resource.loading || trends.previousResource.loading) && !trends.data && (
        <StateMessage variant="loading">Loading trends...</StateMessage>
      )}
      {trends.resource.error && (
        <StateMessage variant="error" title="Could not load trends for this period.">{trends.resource.error}</StateMessage>
      )}
      {trends.previousResource.error && (
        <StateMessage variant="error" title="Could not load the previous-period comparison.">{trends.previousResource.error}</StateMessage>
      )}

      {trends.data && (
        <>
          <TabPanel
            id="trends-panel-summary"
            labelledBy="trends-tab-summary"
            active={activeTab === "summary"}
          >
            <TrendSummary trends={trends} marginTarget={marginTarget} />
          </TabPanel>
          <TabPanel
            id="trends-panel-sales"
            labelledBy="trends-tab-sales"
            active={activeTab === "sales"}
          >
            <TrendSections trends={trends} marginTarget={marginTarget} view="sales" />
          </TabPanel>
          <TabPanel
            id="trends-panel-profit"
            labelledBy="trends-tab-profit"
            active={activeTab === "profit"}
          >
            <TrendSections trends={trends} marginTarget={marginTarget} view="profit" />
          </TabPanel>
          <TabPanel
            id="trends-panel-patterns"
            labelledBy="trends-tab-patterns"
            active={activeTab === "patterns"}
          >
            <TrendSections trends={trends} marginTarget={marginTarget} view="patterns" />
          </TabPanel>
          <TabPanel
            id="trends-panel-payments"
            labelledBy="trends-tab-payments"
            active={activeTab === "payments"}
          >
            <TrendSections trends={trends} marginTarget={marginTarget} view="payments" />
          </TabPanel>
        </>
      )}
    </div>
  );
}
