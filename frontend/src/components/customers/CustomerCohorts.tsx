import MetricGrid from "../MetricGrid";
import { useCallback } from "react";
import DataQualityNotice from "../DataQualityNotice";
import CsvExportButton from "../CsvExportButton";
import MetricCard from "../MetricCard";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { useAnalyticsDateRange } from "../../context/AnalyticsDateRangeContext";
import { useApiResource } from "../../hooks/useApiResource";
import { formatCount } from "../../lib/format";
import {
  getCustomerCohorts,
  type CustomerCohortsResponse,
} from "../../services/api";

function cohortLabel(value: string): string {
  return new Date(`${value}-01T00:00:00`).toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  });
}

function retentionClass(value: string | null): string {
  if (value === null) return "is-empty";
  const percent = Number(value);
  if (percent === 0) return "level-0";
  if (percent <= 25) return "level-1";
  if (percent <= 50) return "level-2";
  if (percent <= 75) return "level-3";
  return "level-4";
}

export default function CustomerCohorts() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const resource = useApiResource<CustomerCohortsResponse>(
    `customer-cohorts:${rangeKey}`,
    useCallback(() => getCustomerCohorts(range), [range])
  );
  const result = resource.data;
  const warnings = result
    ? [
        ...(result.excluded_customer_count
          ? [`${formatCount(result.excluded_customer_count)} customers cannot be grouped because their first-visit date is missing or unusable.`]
          : []),
        ...(result.data_quality.duplicate_customer_ids
          ? [`${formatCount(result.data_quality.duplicate_customer_ids)} customer records use the same ID and are not included.`]
          : []),
        ...(result.data_quality.transactions_invalid_date
          ? [`${formatCount(result.data_quality.transactions_invalid_date)} bills have invalid dates and cannot show whether customers came back.`]
          : []),
      ]
    : [];

  if (resource.loading && !result) {
    return <StateMessage variant="loading">Loading return visits...</StateMessage>;
  }
  if (resource.error) {
    return <StateMessage variant="error" title="Could not load return visits.">{resource.error}</StateMessage>;
  }
  if (!result) return null;

  const maxOffset = result.cohorts.reduce(
    (maximum, cohort) => Math.max(maximum, cohort.retention.length - 1),
    0
  );
  const offsets = Array.from({ length: maxOffset + 1 }, (_, index) => index);
  const exportRows = result.cohorts.map((cohort) => ({
    first_visit: cohort.cohort_month,
    customers: cohort.cohort_size,
    ...Object.fromEntries(offsets.map((offset) => [
      `month_${offset}_retention_percent`, cohort.retention[offset]?.retention_percent,
    ])),
  }));

  return (
    <>
      <SectionHeader
        title="Customers by first visit"
        description="Shows how many customers from each first-visit month came back in later months."
      />
      <DataQualityNotice warnings={warnings} />
      <MetricGrid>
        <MetricCard label="Customers included" value={formatCount(result.cohort_customer_count)} detail={`${formatCount(result.cohorts.length)} first-visit months`} />
        <MetricCard label="Customers with usable IDs" value={formatCount(result.total_customer_count)} detail="Duplicate and missing IDs left out" />
        <MetricCard label="Not included" value={formatCount(result.excluded_customer_count)} detail="Missing or unusable first-visit dates" />
        <MetricCard label="Months tracked" value={`${result.retention_months} months`} detail="From the first-visit month onward" />
      </MetricGrid>

      {result.cohorts.length === 0 ? (
        <StateMessage variant="empty">No customer groups are available for this period.</StateMessage>
      ) : (
        <div className="customer-cohort-card">
          <div className="raw-table-export">
            <CsvExportButton filename="tnm-customer-cohorts.csv" columns={[
              { key: "first_visit", label: "First visit" },
              { key: "customers", label: "Customers" },
              ...offsets.map((offset) => ({ key: `month_${offset}_retention_percent`, label: `Month ${offset} return %` })),
            ]} rows={exportRows} />
          </div>
          <div className="customer-cohort-scroll" tabIndex={0} aria-label="Return rate by first-visit month">
            <table className="customer-cohort-table">
              <caption>
                Customers are grouped by their first-visit month. {formatCount(result.cohort_customer_count)} customers are included; {formatCount(result.excluded_customer_count)} are not included.
              </caption>
              <thead>
                <tr>
                  <th scope="col">First visit</th>
                  <th scope="col">Customers</th>
                  {offsets.map((offset) => <th scope="col" key={offset}>Month {offset}</th>)}
                </tr>
              </thead>
              <tbody>
                {result.cohorts.map((cohort) => (
                  <tr key={cohort.cohort_month}>
                    <th scope="row">{cohortLabel(cohort.cohort_month)}</th>
                    <td>{formatCount(cohort.cohort_size)}</td>
                    {offsets.map((offset) => {
                      const cell = cohort.retention[offset];
                      const label = cell?.retention_percent == null
                        ? "not enough time has passed"
                        : `${cell.retention_percent}% came back`;
                      return (
                        <td key={offset}>
                          <span
                            className={`customer-cohort-cell ${retentionClass(cell?.retention_percent ?? null)}`}
                            aria-label={`${cohortLabel(cohort.cohort_month)}, month ${offset}: ${label}`}
                            title={label}
                          >
                            {cell?.retention_percent == null ? "—" : `${Number(cell.retention_percent).toFixed(0)}%`}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
