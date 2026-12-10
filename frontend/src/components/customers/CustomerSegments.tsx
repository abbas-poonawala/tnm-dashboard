import MetricGrid from "../MetricGrid";
import { useCallback } from "react";
import {
  ActiveCustomersChart,
  ClvChart,
  FrequencyChart,
  NewReturningChart,
  RfmScatterChart,
} from "../charts/CustomerCharts";
import DataQualityNotice from "../DataQualityNotice";
import MetricCard from "../MetricCard";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { useAnalyticsDateRange } from "../../context/AnalyticsDateRangeContext";
import { useApiResource } from "../../hooks/useApiResource";
import { formatCount, formatCurrency } from "../../lib/format";
import {
  getCustomerSegments,
  type CustomerSegmentsResponse,
} from "../../services/api";

function percent(value: string | null): string {
  return value === null ? "—" : `${Number(value).toFixed(1)}%`;
}

export default function CustomerSegments() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const resource = useApiResource<CustomerSegmentsResponse>(
    `customer-segments:${rangeKey}`,
    useCallback(() => getCustomerSegments(range), [range])
  );
  const result = resource.data;
  const warnings = result
    ? [
        ...(result.data_quality.duplicate_customer_ids
          ? [`${formatCount(result.data_quality.duplicate_customer_ids)} customer records use the same ID. Their purchase history is kept separate to avoid mixing customers.`]
          : []),
        ...(result.data_quality.missing_customer_ids
          ? [`${formatCount(result.data_quality.missing_customer_ids)} customer records have no ID and are not included.`]
          : []),
        ...(result.summary.unclassified_customers
          ? [`${formatCount(result.summary.unclassified_customers)} customers have no first-visit date, so they are not shown as new or returning.`]
          : []),
        ...(result.data_quality.transactions_invalid_date
          ? [`${formatCount(result.data_quality.transactions_invalid_date)} bills have invalid dates and are not included in the activity charts.`]
          : []),
        ...(result.data_quality.transactions_duplicate_bill_number
          ? [`${formatCount(result.data_quality.transactions_duplicate_bill_number)} duplicate bill rows are not counted.`]
          : []),
        ...(result.data_quality.transactions_invalid_total
          ? [`${formatCount(result.data_quality.transactions_invalid_total)} bills have invalid totals. These customers are left out of the group and spending charts.`]
          : []),
      ]
    : [];

  if (resource.loading && !result) {
    return <StateMessage variant="loading">Loading customer groups...</StateMessage>;
  }
  if (resource.error) {
    return <StateMessage variant="error" title="Could not load customer groups.">{resource.error}</StateMessage>;
  }
  if (!result) return null;

  const { summary } = result;
  return (
    <>
      <SectionHeader
        title="Customer groups and buying habits"
        description="See who bought, how often they bought, and how much they spent in the selected period."
      />
      <DataQualityNotice warnings={warnings} />
      <MetricGrid>
        <MetricCard label="Customers who bought" value={formatCount(summary.active_customers)} detail="At least one bill in the selected period" />
        <MetricCard label="Repeat customers" value={percent(summary.repeat_rate_percent)} detail={`${formatCount(summary.repeat_customers)} customers bought at least twice`} />
        <MetricCard
          label="New / returning"
          value={`${formatCount(summary.new_customers)} / ${formatCount(summary.returning_customers)}`}
          detail={`${formatCount(summary.unclassified_customers)} customers have no first-visit date`}
        />
        <MetricCard label="Average spend" value={formatCurrency(summary.average_clv)} detail="Average recorded bill total per customer" />
      </MetricGrid>

      {summary.active_customers > 0 && (
        <div className="customer-repeat-bullet">
          <div className="customer-repeat-heading">
            <span>Customers who bought again</span>
            <strong>{percent(summary.repeat_rate_percent)}</strong>
          </div>
          <div
            className="customer-repeat-track"
            role="progressbar"
            aria-label="Customers who bought at least twice"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Number(summary.repeat_rate_percent ?? 0)}
          >
            <span style={{ width: `${Number(summary.repeat_rate_percent ?? 0)}%` }} />
          </div>
          <p>
            {formatCount(summary.repeat_customers)} of {formatCount(summary.active_customers)} active customers
            purchased at least twice in the selected range.
          </p>
        </div>
      )}

      {summary.active_customers === 0 ? (
        <StateMessage variant="empty">No customer purchase activity is available for this date range.</StateMessage>
      ) : (
        <>
          <div className="customer-chart-grid">
            <ActiveCustomersChart rows={result.activity} />
            <NewReturningChart rows={result.activity} />
            <FrequencyChart rows={result.frequency_histogram} />
            <ClvChart rows={result.clv_histogram} excludedCount={result.data_quality.clv_excluded_customers ?? 0} />
          </div>

          <section className="overview-table-section">
            <SectionHeader
              title="Buying patterns"
              description="Each dot is one customer. Left means longer since their last bill; higher means more bills. Larger dots mean more spend."
            />
            <div className="customer-segment-list" aria-label="Customer group counts">
              {result.rfm_segments.map((row) => (
                <div className="customer-segment-chip" key={row.segment}>
                  <span>{row.segment}</span>
                  <strong>{formatCount(row.customers)}</strong>
                </div>
              ))}
            </div>
            <p className="data-message">
              Average bills per customer: {summary.average_frequency ?? "—"}.
              {" "}{formatCount(result.data_quality.rfm_excluded_customers ?? 0)} customers are left out of this chart.
              {" "}{formatCount(result.data_quality.clv_excluded_customers ?? 0)} customers are left out of the spending chart.
            </p>
            <RfmScatterChart rows={result.rfm_points} excludedCount={result.data_quality.rfm_excluded_customers ?? 0} />
          </section>
        </>
      )}
    </>
  );
}
