import MetricGrid from "../MetricGrid";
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
          ? [`${formatCount(result.excluded_customer_count)} customers have incomplete bill totals and are not included in the sales-share chart.`]
          : []),
        ...(result.data_quality.transactions_invalid_date
          ? [`${formatCount(result.data_quality.transactions_invalid_date)} bills have invalid dates and are not included in customer sales history.`]
          : []),
        ...(result.data_quality.duplicate_customer_ids
          ? [`${formatCount(result.data_quality.duplicate_customer_ids)} customer records use the same ID and are not included.`]
          : []),
        ...(result.data_quality.missing_customer_ids
          ? [`${formatCount(result.data_quality.missing_customer_ids)} customer records have no ID and are not included.`]
          : []),
      ]
    : [];

  if (resource.loading && !result) {
    return <StateMessage variant="loading">Loading top customers...</StateMessage>;
  }
  if (resource.error) {
    return <StateMessage variant="error" title="Could not load top customers.">{resource.error}</StateMessage>;
  }
  if (!result) return null;

  return (
    <>
      <SectionHeader
        title="Top customers and sales share"
        description="Shows how much of all recorded sales comes from the highest-spending customers."
      />
      <DataQualityNotice warnings={warnings} />
      <MetricGrid>
        <MetricCard label="Total sales" value={formatCurrency(result.total_revenue)} detail={`${formatCount(result.included_customer_count)} customers with complete bill totals`} />
        <MetricCard label="Top 10% of customers" value={percent(result.top_10_percent_revenue_share)} detail="Share of sales from the highest-spending customers" />
        <MetricCard label="Top 20% of customers" value={percent(result.top_20_percent_revenue_share)} detail="Share of sales from the highest-spending customers" />
        <MetricCard label="Spending gap" value={result.gini_coefficient ?? "—"} detail="0 means sales are evenly spread; 1 means sales are concentrated in fewer customers" />
      </MetricGrid>
      {result.included_customer_count === 0 ? (
        <StateMessage variant="empty">No complete customer sales history is available.</StateMessage>
      ) : (
        <ConcentrationChart rows={result.points} excludedCount={result.excluded_customer_count} />
      )}
    </>
  );
}
