import { useState } from "react";
import ContextualQuip from "../components/ContextualQuip";
import DataQualityNotice from "../components/DataQualityNotice";
import FilterBar from "../components/FilterBar";
import StateMessage from "../components/StateMessage";
import TrendSections from "../components/trends/TrendSections";
import TrendSummary from "../components/trends/TrendSummary";
import { useTrendsData } from "../components/trends/useTrendsData";
import { loadSettings } from "../lib/settings";

export default function Trends() {
  const trends = useTrendsData();
  const [marginTarget, setMarginTarget] = useState(() => loadSettings().marginTarget);
  const hasError = Boolean(trends.resource.error || trends.previousResource.error);

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">BUSINESS PERFORMANCE</p>
          <h2>Trends</h2>
          <p>
            Compare this month-to-date with the same elapsed stage last month.
            <ContextualQuip
              trigger={hasError ? "apiError" : "productsDataIssues"}
              active={hasError || trends.warnings.length > 0}
            />
          </p>
        </div>
        <FilterBar
          filters={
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
          }
        />
      </div>

      <DataQualityNotice warnings={trends.warnings} />

      {(trends.resource.loading || trends.previousResource.loading) && !trends.data && (
        <StateMessage variant="loading">Loading monthly comparison...</StateMessage>
      )}
      {trends.resource.error && (
        <StateMessage variant="error" title="Could not load current-month trends.">{trends.resource.error}</StateMessage>
      )}
      {trends.previousResource.error && (
        <StateMessage variant="error" title="Could not load previous-month comparison.">{trends.previousResource.error}</StateMessage>
      )}

      {trends.data && (
        <>
          <TrendSummary trends={trends} marginTarget={marginTarget} />
          <TrendSections trends={trends} marginTarget={marginTarget} />
        </>
      )}
    </div>
  );
}
