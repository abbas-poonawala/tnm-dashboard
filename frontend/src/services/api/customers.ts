import { queryString, request } from "./client";
import type { DateRangeQuery } from "./analytics";
import type { Transaction } from "./sales";

export interface Customer {
  sheet_row: number;
  customer_id: string | null;
  customer_name: string | null;
  phone1: string | null;
  phone2: string | null;
  first_visit: string | null;
  last_visit: string | null;
  expenditure: string | null;
  total_bills: string | null;
  points: string | null;
  duplicate_customer_id: boolean;
  transaction_count: number | null;
}

export interface CustomersResponse {
  status: string;
  summary: {
    customer_count: number;
    unique_customer_count: number;
    duplicate_customer_ids: number;
    rows_missing_customer_id: number;
  };
  total: number;
  limit: number;
  offset: number;
  customers: Customer[];
}

export interface CustomerDetail {
  status: string;
  customer: Customer;
  transactions: Transaction[];
}

export async function getCustomers(
  search?: string,
  limit = 100,
  offset = 0
): Promise<CustomersResponse> {
  return request<CustomersResponse>(
    `/api/customers${queryString({ search, limit, offset })}`
  );
}

export async function getCustomer(
  customerId: string
): Promise<CustomerDetail> {
  return request<CustomerDetail>(
    `/api/customers/${encodeURIComponent(customerId)}`
  );
}

export interface CustomerDataQuality {
  customer_records: number;
  unique_customers: number;
  duplicate_customer_ids: number;
  duplicate_customer_records: number;
  missing_customer_ids: number;
  transactions_missing_customer_id: number;
  transactions_unknown_customer_id: number;
  transactions_duplicate_customer_id: number;
  transactions_invalid_date: number;
  transactions_missing_bill_number: number;
  transactions_duplicate_bill_number: number;
  transactions_invalid_total: number;
  rfm_excluded_customers?: number;
  clv_excluded_customers?: number;
}

export interface CustomerActivityPoint {
  period_start: string;
  active_customers: number;
  new_customers: number;
  returning_customers: number;
  unclassified_customers: number;
}

export interface CustomerHistogramBand {
  label: string;
  min: number | string;
  max: number | string | null;
  customers: number;
}

export interface CustomerRfmPoint {
  customer_id: string;
  recency_days: number;
  frequency: number;
  monetary: string;
  r_score: number;
  f_score: number;
  m_score: number;
  segment: string;
}

export interface CustomerSegmentsResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  grain: "daily" | "weekly" | "monthly";
  summary: {
    active_customers: number;
    new_customers: number;
    returning_customers: number;
    unclassified_customers: number;
    repeat_customers: number;
    repeat_rate_percent: string | null;
    average_frequency: string | null;
    average_clv: string | null;
  };
  activity: CustomerActivityPoint[];
  frequency_histogram: CustomerHistogramBand[];
  clv_histogram: CustomerHistogramBand[];
  rfm_segments: Array<{ segment: string; customers: number }>;
  rfm_points: CustomerRfmPoint[];
  data_quality: CustomerDataQuality;
}

export interface CustomerCohortRetention {
  month_offset: number;
  active_customers: number;
  retention_percent: string | null;
}

export interface CustomerCohort {
  cohort_month: string;
  cohort_size: number;
  retention: CustomerCohortRetention[];
}

export interface CustomerCohortsResponse {
  status: string;
  as_of_date: string | null;
  retention_months: number;
  total_customer_count: number;
  cohort_customer_count: number;
  excluded_customer_count: number;
  exclusion_reasons: {
    missing_first_visit: number;
    invalid_first_visit: number;
    first_visit_after_as_of: number;
  };
  cohorts: CustomerCohort[];
  data_quality: CustomerDataQuality;
}

export interface LapsedCustomer {
  customer_id: string;
  customer_name: string | null;
  phone1: string | null;
  last_visit: string;
  days_since_last_visit: number;
  bill_count: number;
  lifetime_value: string | null;
}

export interface LapsedCustomersResponse {
  status: string;
  as_of_date: string | null;
  threshold_days: number;
  total: number;
  customers: LapsedCustomer[];
  exclusion_reasons: {
    missing_last_visit: number;
    invalid_last_visit: number;
    future_last_visit: number;
  };
  data_quality: CustomerDataQuality;
}

export interface CustomerConcentrationPoint {
  customer_share: string;
  revenue_share: string;
  cumulative_revenue: string;
}

export interface CustomerConcentrationResponse {
  status: string;
  as_of_date: string | null;
  total_customer_count: number;
  included_customer_count: number;
  excluded_customer_count: number;
  total_revenue: string;
  top_10_percent_revenue_share: string | null;
  top_20_percent_revenue_share: string | null;
  gini_coefficient: string | null;
  points: CustomerConcentrationPoint[];
  data_quality: CustomerDataQuality;
}

export async function getCustomerSegments(
  range: DateRangeQuery
): Promise<CustomerSegmentsResponse> {
  return request<CustomerSegmentsResponse>(
    `/api/customers/analytics/segments${queryString(range)}`
  );
}

export async function getCustomerCohorts(
  range: DateRangeQuery
): Promise<CustomerCohortsResponse> {
  return request<CustomerCohortsResponse>(
    `/api/customers/analytics/cohorts${queryString(range)}`
  );
}

export async function getLapsedCustomers(
  range: DateRangeQuery,
  days = 90
): Promise<LapsedCustomersResponse> {
  return request<LapsedCustomersResponse>(
    `/api/customers/analytics/lapsed${queryString({ ...range, days })}`
  );
}

export async function getCustomerConcentration(
  range: DateRangeQuery
): Promise<CustomerConcentrationResponse> {
  return request<CustomerConcentrationResponse>(
    `/api/customers/analytics/concentration${queryString(range)}`
  );
}
