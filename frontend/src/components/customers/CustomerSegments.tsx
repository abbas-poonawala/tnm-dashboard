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
          ? [`${formatCount(result.data_quality.duplicate_customer_ids)} duplicated Customer ID(s) are excluded from analytics.`]
          : []),
        ...(result.data_quality.missing_customer_ids
          ? [`${formatCount(result.data_quality.missing_customer_ids)} customer record(s) without an ID are excluded.`]
          : []),
        ...(result.summary.unclassified_customers
          ? [`${formatCount(result.summary.unclassified_customers)} active customer(s) have no usable first-visit date and are outside the new/returning split.`]
          : []),
        ...(result.data_quality.transactions_invalid_date
          ? [`${formatCount(result.data_quality.transactions_invalid_date)} bill date(s) are invalid and excluded from activity.`]
          : []),
        ...(result.data_quality.transactions_duplicate_bill_number
          ? [`${formatCount(result.data_quality.transactions_duplicate_bill_number)} duplicate bill row(s) are excluded from customer counts.`]
          : []),
        ...(result.data_quality.transactions_invalid_total
          ? [`${formatCount(result.data_quality.transactions_invalid_total)} bill total(s) are invalid; affected customers are excluded from RFM and value distributions.`]
          : []),
      ]
    : [];

  if (resource.loading && !result) {
    return <StateMessage variant="loading">Loading customer segments...</StateMessage>;
  }
  if (resource.error) {
    return <StateMessage variant="error" title="Could not load customer segments.">{resource.error}</StateMessage>;
  }
  if (!result) return null;

  const { summary } = result;
  return (
    <>
      <SectionHeader
        title="Segments and purchasing behaviour"
        description="Selected-range activity, repeat purchase, customer value, and RFM positioning"
      />
      <DataQualityNotice warnings={warnings} />
      <div className="metrics-grid">
        <MetricCard label="Active customers" value={formatCount(summary.active_customers)} detail="At least one valid bill in range" />
        <MetricCard label="Repeat rate" value={percent(summary.repeat_rate_percent)} detail={`${formatCount(summary.repeat_customers)} customers with 2+ bills`} />
        <MetricCard
          label="New / returning"
          value={`${formatCount(summary.new_customers)} / ${formatCount(summary.returning_customers)}`}
          detail={`${formatCount(summary.unclassified_customers)} unclassified first visits`}
        />
        <MetricCard label="Average customer value" value={formatCurrency(summary.average_clv)} detail="Recorded collected value to date" />
      </div>

      {summary.active_customers > 0 && (
        <div className="customer-repeat-bullet">
          <div className="customer-repeat-heading">
            <span>Repeat purchase share</span>
            <strong>{percent(summary.repeat_rate_percent)}</strong>
          </div>
          <div
            className="customer-repeat-track"
            role="progressbar"
            aria-label="Active customers with at least two bills"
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
              title="RFM segments"
              description="Recency and frequency use the selected range; monetary value uses valid selected-period bill totals"
            />
            <div className="customer-segment-list" aria-label="RFM segment counts">
              {result.rfm_segments.map((row) => (
                <div className="customer-segment-chip" key={row.segment}>
                  <span>{row.segment}</span>
                  <strong>{formatCount(row.customers)}</strong>
                </div>
              ))}
            </div>
            <p className="data-message">
              Average purchase frequency: {summary.average_frequency ?? "—"} bills per active customer.
              {" "}{formatCount(result.data_quality.rfm_excluded_customers ?? 0)} customer(s) excluded from RFM.
              {" "}{formatCount(result.data_quality.clv_excluded_customers ?? 0)} excluded from the value distribution.
            </p>
            <RfmScatterChart rows={result.rfm_points} excludedCount={result.data_quality.rfm_excluded_customers ?? 0} />
          </section>
        </>
      )}
    </>
  );
}
