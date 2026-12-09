import { useCallback } from "react";
import { ConcentrationChart } from "../charts/CustomerCharts";
import DataQualityNotice from "../DataQualityNotice";
import MetricCard from "../MetricCard";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { useAnalyticsDateRange } from "../../context/AnalyticsDateRangeContext";
import { useApiResource } from "../../hooks/useApiResource";
import { formatCount, formatCurrency } from "../../lib/format";
import {
  getCustomerConcentration,
  type CustomerConcentrationResponse,
} from "../../services/api";

function percent(value: string | null): string {
  return value === null ? "—" : `${Number(value).toFixed(1)}%`;
}

export default function CustomerConcentration() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const resource = useApiResource<CustomerConcentrationResponse>(
    `customer-concentration:${rangeKey}`,
    useCallback(() => getCustomerConcentration(range), [range])
  );
  const result = resource.data;
  const warnings = result
    ? [
        ...(result.excluded_customer_count
          ? [`${formatCount(result.excluded_customer_count)} customer(s) have invalid lifetime bill totals and are excluded from the curve.`]
          : []),
        ...(result.data_quality.transactions_invalid_date
          ? [`${formatCount(result.data_quality.transactions_invalid_date)} bill date(s) are invalid and excluded from lifetime histories.`]
          : []),
        ...(result.data_quality.duplicate_customer_ids
          ? [`${formatCount(result.data_quality.duplicate_customer_ids)} duplicated Customer ID(s) are excluded.`]
          : []),
        ...(result.data_quality.missing_customer_ids
          ? [`${formatCount(result.data_quality.missing_customer_ids)} customer record(s) without an ID are excluded.`]
          : []),
      ]
    : [];

  if (resource.loading && !result) {
    return <StateMessage variant="loading">Loading customer concentration...</StateMessage>;
  }
  if (resource.error) {
    return <StateMessage variant="error" title="Could not load customer concentration.">{resource.error}</StateMessage>;
  }
  if (!result) return null;

  return (
    <>
      <SectionHeader
        title="Revenue concentration"
        description="All-history recorded collected bill value through the selected end date"
      />
      <DataQualityNotice warnings={warnings} />
      <div className="metrics-grid">
        <MetricCard label="Customer revenue" value={formatCurrency(result.total_revenue)} detail={`${formatCount(result.included_customer_count)} customers with complete totals`} />
        <MetricCard label="Top 10% share" value={percent(result.top_10_percent_revenue_share)} detail="Highest-value customers" />
        <MetricCard label="Top 20% share" value={percent(result.top_20_percent_revenue_share)} detail="Highest-value customers" />
        <MetricCard label="Gini coefficient" value={result.gini_coefficient ?? "—"} detail="0 is equal; 1 is fully concentrated" />
      </div>
      {result.included_customer_count === 0 ? (
        <StateMessage variant="empty">No complete customer revenue histories are available.</StateMessage>
      ) : (
        <ConcentrationChart rows={result.points} excludedCount={result.excluded_customer_count} />
      )}
    </>
  );
}
