import axios from "axios";
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? "http://127.0.0.1:8000" : "")
).replace(/\/+$/, "");
const AUTH_STORAGE_KEY = "tnm_basic_auth";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

apiClient.interceptors.request.use((config) => {
  const authorization = sessionStorage.getItem(AUTH_STORAGE_KEY);

  if (authorization) {
    config.headers.Authorization = authorization;
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      sessionStorage.getItem(AUTH_STORAGE_KEY)
    ) {
      window.dispatchEvent(new Event("tnm:unauthorized"));
    }

    return Promise.reject(error);
  }
);

function encodeBasicCredentials(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return `Basic ${btoa(binary)}`;
}
export async function loginWithBasicAuth(
  username: string,
  password: string
): Promise<void> {
  const authorization = encodeBasicCredentials(username, password);

  try {
    await apiClient.get("/api/sources/registry", {
      headers: { Authorization: authorization },
    });

    sessionStorage.setItem(AUTH_STORAGE_KEY, authorization);
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 401) {
        throw new Error("Incorrect username or password.");
      }

      if (error.response?.status === 503) {
        throw new Error("Backend authentication is not configured.");
      }

      if (!error.response) {
        throw new Error("Cannot connect to the TNM backend.");
      }
    }
    throw new Error("Login failed. Please try again.");
  }
}
export async function verifyStoredAuthentication(): Promise<void> {
  await apiClient.get("/api/sources/registry");
}
export function hasStoredAuthentication(): boolean {
  return Boolean(sessionStorage.getItem(AUTH_STORAGE_KEY));
}
export function clearStoredAuthentication(): void {
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
}

export interface BackendHealth {
  status: string;
  service: string;
  message?: string;
}

export interface Product {
  category: string | null;
  sub_category: string | null;
  item: string;
  tab_name: string;
  packet_size: number | null;
  shade: string;
  barcode: string | null;
  hook_stock: number | null;
  cash_price: number | null;
  gpay_price: number | null;
  gpay_price_fallback: boolean;
  alerts: string | null;
  upind: number | null;
  uppack: number | null;
  hook_bhiwandi: number | null;
  original_shade_number: string | null;
  cost_price?: string | null;
  cost_data_status?: "available" | "missing" | "invalid" | "ambiguous";
  total_stock_units?: number | null;
  stock_value_at_cost?: string | null;
  stock_value_at_cash_retail?: string | null;
  stock_value_at_gpay_retail?: string | null;
  profit_reference?: Record<string, unknown>;
}

export interface CatalogValuationSummary {
  product_count: number;
  hook_stock_units: number;
  zero_hook_stock_records: number;
  alert_records: number;
  total_stock_units: number | null;
  known_total_stock_units: number;
  unknown_stock_records: number;
  stock_value_at_cost: string | null;
  known_stock_value_at_cost: string;
  cost_valued_records: number;
  unvalued_stock_records: number;
  cost_price_available_count: number;
  missing_cost_price_count: number;
  cost_price_coverage_percent: string | null;
  stock_value_at_cash_retail: string | null;
  known_stock_value_at_cash_retail: string;
  cash_retail_valued_records: number;
  cash_retail_unvalued_records: number;
  stock_value_at_gpay_retail: string | null;
  known_stock_value_at_gpay_retail: string;
  gpay_retail_valued_records: number;
  gpay_retail_unvalued_records: number;
  missing_packet_size_count: number;
  unmatched_profit_record_count: number;
  ambiguous_profit_match_count: number;
}

export interface ProductsResponse {
  status: string;
  summary: {
    registered_items: number;
    products_found: number;
    missing_hooks_tabs: number;
    unregistered_hooks_tabs: number;
  };
  issues: {
    missing_hooks_tabs: string[];
    unregistered_hooks_tabs: string[];
  };
  header_issues: Array<Record<string, unknown>>;
  invalid_data_types: Array<Record<string, unknown>>;
  data_quality_warnings: string[];
  valuation_summary: CatalogValuationSummary;
  products: Product[];
}

export interface CatalogAudit {
  status: string;
  summary: {
    product_records: number;
    duplicate_shade_groups: number;
    duplicate_barcode_groups: number;
    missing_cash_prices: number;
    gpay_price_fallbacks: number;
    missing_hook_stock: number;
    zero_hook_stock: number;
    missing_packet_sizes: number;
    invalid_headers: number;
    invalid_data_types: number;
    dewdrop_original_numbers_missing: number;
    missing_cost_matches: number;
    ambiguous_profit_matches: number;
    invalid_cost_values: number;
    invalid_profit_values: number;
    unmatched_profit_records: number;
    missing_cost_valuations: number;
    missing_cash_retail_valuations: number;
    missing_gpay_retail_valuations: number;
  };
  duplicates: {
    shades: Array<Record<string, unknown>>;
    barcodes: Array<Record<string, unknown>>;
  };
  missing_fields: {
    cash_price: Array<Record<string, unknown>>;
    hook_stock: Array<Record<string, unknown>>;
    packet_size: Array<Record<string, unknown>>;
  };
  source_fields: Record<string, unknown>;
  unmatched_profit_records: Array<Record<string, unknown>>;
  valuation: {
    missing_cost: Array<Record<string, unknown>>;
    missing_cash_retail: Array<Record<string, unknown>>;
    missing_gpay_retail: Array<Record<string, unknown>>;
    invalid_cost_values: Array<Record<string, unknown>>;
    invalid_profit_values: Array<Record<string, unknown>>;
    coverage: CatalogValuationSummary;
  };
  valuation_summary: CatalogValuationSummary;
  invalid_headers: Array<Record<string, unknown>>;
  invalid_data_types: Array<Record<string, unknown>>;
  dewdrop_original_shade_numbers: {
    records: number;
    available: number;
    missing: Array<Record<string, unknown>>;
    warnings: string[];
  };
  catalogue_issues: Record<string, unknown>;
}

export interface SalesSummary {
  status: string;
  read_only: boolean;
  record_counts: Record<string, number>;
  issue_count: number;
  severity_counts: Record<string, number>;
  issue_type_counts: Record<string, number>;
  sales: {
    collected_revenue: string | null;
    product_revenue_all_item_rows: string | null;
    product_revenue_matched_bills: string | null;
    recorded_item_profit: string | null;
    bills_with_valid_final_totals: number;
  };
  reconciliation: {
    checked: number;
    matched: number;
    with_residual: number;
    not_comparable: number;
    total_absolute_residual: string | null;
    maximum_absolute_residual: string | null;
    status_counts: Record<string, number>;
  };
  profit_reconciliation: {
    checked: number;
    mismatch_count: number;
    missing_bill_profit: number;
    missing_item_profit: number;
  };
  other_checks: Record<string, number>;
  headers: Record<string, HeaderCheck>;
}

export interface HeaderCheck {
  valid: boolean;
  actual: string[];
  missing_expected: string[];
}

export interface SalesIssue {
  id: string;
  type: string;
  severity: string;
  source_sheet: string;
  source_row: number | null;
  bill_no: string | null;
  message: string;
  expected: unknown;
  actual: unknown;
  difference: string | null;
  details?: Record<string, unknown>;
}

export interface SalesIssuesResponse {
  status: string;
  count: number;
  issues: SalesIssue[];
}

export interface SalesAudit {
  status: string;
  read_only: boolean;
  privacy: {
    customer_names_returned: boolean;
    customer_phone_numbers_returned: boolean;
    customer_ids_returned: boolean;
    raw_sheet_rows_returned: boolean;
  };
  record_counts: Record<string, number>;
  headers: Record<string, HeaderCheck>;
  bills: {
    duplicate_bill_numbers: number;
    rows_missing_bill_number: number;
    payment_mode_distribution: Record<string, number>;
    distinct_dates: number;
    date_samples: string[];
    numeric_errors: Record<string, number>;
  };
  bill_items: {
    orphan_or_missing_bill_reference_rows: number;
    orphan_rows: Array<Record<string, unknown>>;
    line_total_mismatches: number;
    numeric_errors: Record<string, number>;
  };
  bill_reconciliation: {
    checked: number;
    matched: number;
    with_residual: number;
    not_comparable: number;
    total_absolute_residual: string | null;
    maximum_absolute_residual: string | null;
    status_counts: Record<string, number>;
    missing_item_bill_details: Array<Record<string, unknown>>;
  };
  bill_profit_reconciliation: {
    checked: number;
    mismatch_count: number;
    missing_bill_profit: number;
    missing_item_profit: number;
  };
  customers: Record<string, number>;
  profit_reference: {
    duplicate_item_shade_combinations: number;
    numeric_errors: Record<string, number>;
  };
  issue_count: number;
  issues: SalesIssue[];
  notes: string[];
}

export interface TransactionItem {
  sheet_row: number;
  item: string;
  shade: string;
  quantity: string;
  price: string;
  profit: string;
  total: string;
}

export interface Transaction {
  sheet_row: number;
  bill_no: string | null;
  customer_id: string | null;
  date: string;
  time: string;
  payment_mode: string;
  courier_charges: string | null;
  gpay_charges: string | null;
  final_total: string | null;
  total_profit: string | null;
  items: TransactionItem[];
  item_count: number;
  duplicate_bill_number: boolean;
}

export interface TransactionsResponse {
  status: string;
  total: number;
  overall_total: number;
  limit: number;
  offset: number;
  available_payment_modes: string[];
  transactions: Transaction[];
}

export interface TransactionDetail {
  status: string;
  bill_no: string;
  duplicate_bill_number: boolean;
  records: Transaction[];
}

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

export interface RegistryResponse {
  status: string;
  count: number;
  items: Array<{
    item: string;
    tab_name: string;
    packet_size: string;
  }>;
}

export interface Supplier {
  sheet_row: number;
  supplier_name: string;
  contact_person: string;
  whatsapp_number: string;
  city: string;
  typical_lead_time_days: number | null;
  minimum_order_value: number | null;
  delivery_terms: string;
  status: string;
  notes: string;
}

export interface SupplierCandidate {
  slot: string;
  supplier_name: string;
  priority: number | null;
  priority_missing: boolean;
}

export interface SupplierArticleMapping {
  sheet_row: number;
  category: string;
  sub_category: string;
  article_name: string;
  shade_variants: string;
  candidates: SupplierCandidate[];
  selected_supplier: string | null;
  duplicate: boolean;
}

export interface SupplierIssue {
  type: string;
  source_sheet: string;
  source_row?: number | null;
  source_rows?: number[];
  field?: string;
  value?: string;
  message?: string;
  priority?: number | null;
  supplier_names?: string[];
  key?: {
    category?: string;
    sub_category?: string;
    article_name?: string;
    shade_variants?: string;
  };
}

export interface SupplierData {
  status: string;
  summary: {
    supplier_count: number;
    article_mapping_count: number;
    duplicate_mapping_groups: number;
    issue_count: number;
  };
  suppliers: Supplier[];
  article_mappings: SupplierArticleMapping[];
  issues: SupplierIssue[];
}

export interface DateRangeQuery {
  start_date?: string;
  end_date?: string;
}

export interface AnalyticsDataQuality {
  duplicate_bill_numbers: number;
  orphan_bill_item_rows: number;
  reconciliation_warning_count: number;
  unmatched_catalog_item_rows: number;
  unparseable_bill_date_rows: number;
  unparseable_matched_item_date_rows: number;
  invalid_product_total_rows: number;
  invalid_recorded_profit_rows: number;
  invalid_quantity_rows: number;
}

export type TrendGrain = "daily" | "weekly" | "monthly";

export interface TrendMetricChange {
  change: string | null;
  percent: string | null;
}

export interface TrendsResponse {
  status: string;
  grain: TrendGrain;
  date_range: { start_date: string | null; end_date: string | null };
  latest_complete_period: string | null;
  series: Array<{
    period_start: string;
    bill_count: number;
    collected_revenue: string;
    matched_product_revenue: string;
    recorded_item_profit: string;
    units_sold: string;
    items_per_bill: string;
    courier_charges: string;
    gpay_charges: string;
    profit_per_bill: string;
    gross_margin_percent: string | null;
    average_bill_value: string;
  }>;
  yoy_series: Array<{
    period_start: string;
    previous_year_period_start: string;
    bill_count: number;
    previous_year_bill_count: number;
    collected_revenue: string;
    previous_year_collected_revenue: string;
    matched_product_revenue: string;
    previous_year_matched_product_revenue: string;
    recorded_item_profit: string;
    previous_year_recorded_item_profit: string;
  }>;
  seasonality?: Array<{
    month: number;
    month_name: string;
    average_collected_revenue: string;
    average_bill_count: string;
    years: number;
  }>;
  weekday_totals: Array<{
    weekday: string;
    bill_count: number;
    collected_revenue: string;
  }>;
  courier_charges: string;
  gpay_charges: string;
  profit_per_bill: string;
  gross_margin_percent: string | null;
  daily_revenue_series: Array<{ period_start: string; collected_revenue: string }>;
  festivals: Array<{
    name: string;
    start: string;
    end: string;
    collected_revenue: string;
    bill_count: number;
    share_percent: string | null;
    date_confidence: string;
  }>;
  period_change: Record<
    | "bill_count"
    | "collected_revenue"
    | "matched_product_revenue"
    | "recorded_item_profit"
    | "items_per_bill"
    | "average_bill_value"
    | "units_sold",
    TrendMetricChange
  >;
  payment_mix: Array<{
    payment_mode: string;
    bill_count: number;
    collected_revenue: string;
  }>;
  weekday_hour_heatmap: Array<{
    weekday: string;
    hours: number[];
  }>;
  data_quality: AnalyticsDataQuality;
}

export interface OverviewAnalytics {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  metrics: {
    collected_revenue: string;
    matched_product_revenue: string;
    recorded_item_profit: string;
    bill_count: number;
    units_sold: string;
    items_per_bill: string;
    average_collected_bill_value: string | null;
  };
  daily_trend: Array<{
    date: string;
    bill_count: number;
    collected_revenue: string;
    matched_product_revenue: string;
    recorded_item_profit: string;
  }>;
  category_breakdown: Array<{
    category: string;
    matched_product_revenue: string;
    recorded_item_profit: string;
    quantity_sold: string;
    bill_count: number;
  }>;
  top_products: Array<{
    category: string;
    sub_category: string | null;
    item: string;
    shade: string;
    matched_product_revenue: string;
    recorded_item_profit: string;
    recorded_margin_percent: string | null;
    quantity_sold: string;
    bill_count: number;
  }>;
  data_quality: AnalyticsDataQuality;
}

export interface CategoryAnalytics {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  summary: {
    category_count: number;
    product_count: number;
    variant_count: number;
  };
  categories: Array<{
    category: string;
    sub_category_count: number;
    product_count: number;
    variant_count: number;
    matched_product_revenue: string;
    recorded_item_profit: string;
    quantity_sold: string;
    bill_count: number;
  }>;
  data_quality: AnalyticsDataQuality;
}

export interface ProductAnalyticsRow {
  category: string;
  sub_category: string | null;
  item: string;
  shade: string;
  barcode: string | null;
  hook_stock: number | null;
  cash_price: number | null;
  gpay_price: number | null;
  matched_product_revenue: string;
  recorded_item_profit: string;
  recorded_margin_percent: string | null;
  quantity_sold: string;
  bill_count: number;
}

export interface ProductAnalytics {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  total: number;
  limit: number;
  offset: number;
  available_categories: string[];
  available_items: string[];
  products: ProductAnalyticsRow[];
  data_quality: AnalyticsDataQuality;
}

export type ProductRollupLevel = "item" | "shade";

export interface ProductRollupRow {
  category: string;
  sub_category: string | null;
  item: string;
  shade: string | null;
  matched_product_revenue: string;
  recorded_item_profit: string;
  recorded_margin_percent: string | null;
  quantity_sold: string;
  category_share_percent: string | null;
  shade_concentration_percent: string | null;
  units_per_day: string | null;
  shade_count: number;
  total_stock_units: number | null;
  stock_value_at_cost: string | null;
  stock_value_at_cash_retail: string | null;
  stock_value_at_gpay_retail: string | null;
}

export interface ProductRollupResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  level: ProductRollupLevel;
  days: number;
  rows: ProductRollupRow[];
  data_quality: AnalyticsDataQuality;
}

export interface StockAgeingRow {
  item: string;
  shade: string;
  total_stock_units: number;
  stock_value_at_cost: string | null;
  last_sale_date: string | null;
  age_days: number | null;
  age_bucket: string;
}

export interface StockAgeingResponse {
  status: string;
  as_of: string;
  products: StockAgeingRow[];
  data_quality: AnalyticsDataQuality;
}

export interface ProfitabilityAnalytics {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  summary: {
    matched_product_revenue: string;
    recorded_item_profit: string;
    recorded_margin_percent: string | null;
    line_count: number;
    profitable_line_count: number;
    loss_line_count: number;
  };
  total: number;
  limit: number;
  offset: number;
  products: Array<{
    category: string;
    sub_category: string | null;
    item: string;
    shade: string;
    matched_product_revenue: string;
    recorded_item_profit: string;
    recorded_margin_percent: string | null;
    quantity_sold: string;
    bill_count: number;
  }>;
  data_quality: AnalyticsDataQuality;
}

export interface RestockingData {
  status: string;
  total: number;
  limit: number;
  offset: number;
  items: Array<{
    category: string;
    sub_category: string | null;
    item: string;
    shade: string;
    alerts: string;
    hook_stock: number | null;
    upind: number | null;
    uppack: number | null;
    hook_bhiwandi: number | null;
    supplier: string | null;
  }>;
  data_quality_warnings: string[];
}

export type ProductMetric = "revenue" | "profit" | "units";
export type ProductLevel = "category" | "product";

export interface TopProductRow {
  category: string;
  sub_category: string | null;
  item: string;
  shade: string;
  matched_product_revenue: string;
  recorded_item_profit: string;
  recorded_margin_percent: string | null;
  quantity_sold: string;
  bill_count: number;
}

export interface TopProductsResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  metric: ProductMetric;
  top: TopProductRow[];
  bottom: TopProductRow[];
  data_quality: AnalyticsDataQuality;
}

export interface ProductMarginRow {
  name: string;
  shade: string | null;
  matched_product_revenue: string;
  recorded_item_profit: string;
  margin_percent: string | null;
}

export interface ProductMarginResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  level: ProductLevel;
  rows: ProductMarginRow[];
  data_quality: AnalyticsDataQuality;
}

export interface MarginVolumeRow {
  item: string;
  shade: string;
  quantity_sold: string;
  margin_percent: string | null;
}

export interface MarginVolumeResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  median_units: string | null;
  median_margin_percent: string | null;
  products: MarginVolumeRow[];
  data_quality: AnalyticsDataQuality;
}

export interface ParetoRow {
  item: string;
  shade: string;
  matched_product_revenue: string;
  cumulative_percent: string | null;
}

export interface ParetoResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  products: ParetoRow[];
  data_quality: AnalyticsDataQuality;
}

export interface VelocityRow {
  item: string;
  shade: string;
  units_per_day: string | null;
}

export interface VelocityResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  days: number;
  products: VelocityRow[];
  data_quality: AnalyticsDataQuality;
}

export interface DeadStockRow {
  item: string;
  shade: string;
  total_stock_units: number;
  stock_value_at_cost: string | null;
  last_sale_date: string | null;
}

export interface DeadStockResponse {
  status: string;
  window_days: 60 | 90;
  products: DeadStockRow[];
  data_quality: AnalyticsDataQuality;
}

export interface CategoryShareRow {
  category: string;
  matched_product_revenue: string;
  share_percent: string | null;
}

export interface CategoryShareResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  total_revenue: string;
  categories: CategoryShareRow[];
  data_quality: AnalyticsDataQuality;
}

export interface CategoryShareOverTimeResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  grain: TrendGrain;
  series: Array<{
    period_start: string;
    shares: Record<string, string | null>;
  }>;
  data_quality: AnalyticsDataQuality;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function queryString(params: object): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (
      (typeof value === "string" && value !== "") ||
      typeof value === "number"
    ) {
      search.set(key, String(value));
    }
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

async function request<T>(path: string): Promise<T> {
  try {
    const response = await apiClient.get<T>(path);
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        const body = error.response.data as { detail?: unknown };
        const detail =
          typeof body?.detail === "string"
            ? body.detail
            : error.response.statusText;

        throw new ApiError(
          `TNM API error (${error.response.status}): ${detail}`,
          error.response.status
        );
      }

      throw new ApiError(
        `TNM API is unreachable: ${error.message}`,
        0
      );
    }

    throw new ApiError("Network request failed.", 0);
  }
}

export async function getBackendHealth(): Promise<BackendHealth> {
  return request<BackendHealth>("/api/health");
}

export async function getProducts(): Promise<ProductsResponse> {
  return request<ProductsResponse>("/api/sources/products");
}

export async function getCatalogAudit(): Promise<CatalogAudit> {
  return request<CatalogAudit>("/api/sources/audit");
}

export async function getRegistry(): Promise<RegistryResponse> {
  return request<RegistryResponse>("/api/sources/registry");
}

export async function getSalesSummary(): Promise<SalesSummary> {
  return request<SalesSummary>("/api/sales/summary");
}

export async function getSalesAudit(): Promise<SalesAudit> {
  return request<SalesAudit>("/api/sales/audit");
}

export async function getSalesIssues(
  filters: {
    issue_type?: string;
    severity?: string;
    source_sheet?: string;
  } = {}
): Promise<SalesIssuesResponse> {
  return request<SalesIssuesResponse>(
    `/api/sales/issues${queryString(filters)}`
  );
}

export async function getTransactions(
  limit = 25,
  offset = 0,
  search?: string,
  paymentMode?: string
): Promise<TransactionsResponse> {
  return request<TransactionsResponse>(
    `/api/sales/transactions${queryString({
      limit,
      offset,
      search,
      payment_mode: paymentMode,
    })}`
  );
}

export async function getTransaction(
  billNo: string
): Promise<TransactionDetail> {
  return request<TransactionDetail>(
    `/api/sales/transactions/${encodeURIComponent(billNo)}`
  );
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

export async function getSuppliers(): Promise<SupplierData> {
  return request<SupplierData>("/api/suppliers");
}

export async function getOverviewAnalytics(
  range: DateRangeQuery = {}
): Promise<OverviewAnalytics> {
  return request<OverviewAnalytics>(
    `/api/analytics/overview${queryString(range)}`
  );
}

export async function getTrends(
  params: DateRangeQuery & { grain?: TrendGrain } = {}
): Promise<TrendsResponse> {
  return request<TrendsResponse>(
    `/api/analytics/trends${queryString(params)}`
  );
}

export async function getCategoryAnalytics(
  range: DateRangeQuery = {}
): Promise<CategoryAnalytics> {
  return request<CategoryAnalytics>(
    `/api/analytics/categories${queryString(range)}`
  );
}

export async function getProductAnalytics(
  params: DateRangeQuery & {
    category?: string;
    item?: string;
    limit?: number;
    offset?: number;
  } = {}
): Promise<ProductAnalytics> {
  return request<ProductAnalytics>(
    `/api/analytics/products${queryString(params)}`
  );
}

export async function getProductRollup(
  params: DateRangeQuery & { level?: ProductRollupLevel } = {}
): Promise<ProductRollupResponse> {
  return request<ProductRollupResponse>(
    `/api/analytics/products/rollup${queryString(params)}`
  );
}

export async function getStockAgeing(): Promise<StockAgeingResponse> {
  return request<StockAgeingResponse>("/api/analytics/inventory/ageing");
}

export async function getProfitabilityAnalytics(
  params: DateRangeQuery & {
    category?: string;
    item?: string;
    limit?: number;
    offset?: number;
  } = {}
): Promise<ProfitabilityAnalytics> {
  return request<ProfitabilityAnalytics>(
    `/api/analytics/profitability${queryString(params)}`
  );
}

export async function getRestockingData(
  params: {
    category?: string;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}
): Promise<RestockingData> {
  return request<RestockingData>(
    `/api/analytics/restocking${queryString(params)}`
  );
}

export type BasketCombinationType = "popular_pairs" | "groups_of_3" | "all";

export interface ProductAffinityItemDetail {
  item: string;
  shades: string[];
}

export interface ProductAffinityCombination {
  items: string[];
  item_details: ProductAffinityItemDetail[];
  count: number;
}

export interface ProductAffinityRecommendation {
  product: string;
  suggested_product: string;
  count: number;
}

export interface ProductAffinityResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  combination_type: BasketCombinationType;
  summary: {
    bill_count: number;
    combination_count: number;
    recommendation_count: number;
    excluded_duplicate_bill_numbers: number;
    minimum_bills: number;
    skipped_large_bills: number;
    truncated: boolean;
  };
  combinations: ProductAffinityCombination[];
  recommendations: ProductAffinityRecommendation[];
}

export async function getProductAffinity(params: DateRangeQuery & {
  combination_type?: BasketCombinationType;
  search?: string;
  min_bills?: number;
} = {}): Promise<ProductAffinityResponse> {
  return request<ProductAffinityResponse>(
    `/api/analytics/product-affinity${queryString(params)}`
  );
}


export interface IncomingStockResponse {
  status: string;
  available: boolean;
  total: number;
  summary: { received_units: number; unparseable_dates?: number };
  note: string | null;
  records: Array<{ date: string; item: string; shade: string; quantity: string | null; stock_before: unknown; stock_after: unknown; source_row: number }>;
}

export async function getIncomingStock(range: DateRangeQuery = {}): Promise<IncomingStockResponse> {
  return request<IncomingStockResponse>(`/api/analytics/incoming-stock${queryString(range)}`);
}

export async function getTopProducts(
  params: DateRangeQuery & { metric?: ProductMetric; limit?: number } = {}
): Promise<TopProductsResponse> {
  return request<TopProductsResponse>(
    `/api/analytics/products/top${queryString(params)}`
  );
}

export async function getProductMargin(
  params: DateRangeQuery & { level?: ProductLevel } = {}
): Promise<ProductMarginResponse> {
  return request<ProductMarginResponse>(
    `/api/analytics/products/margin${queryString(params)}`
  );
}

export async function getMarginVolume(
  range: DateRangeQuery = {}
): Promise<MarginVolumeResponse> {
  return request<MarginVolumeResponse>(
    `/api/analytics/products/margin-volume${queryString(range)}`
  );
}

export async function getPareto(
  range: DateRangeQuery = {}
): Promise<ParetoResponse> {
  return request<ParetoResponse>(
    `/api/analytics/products/pareto${queryString(range)}`
  );
}

export async function getVelocity(
  range: DateRangeQuery = {}
): Promise<VelocityResponse> {
  return request<VelocityResponse>(
    `/api/analytics/products/velocity${queryString(range)}`
  );
}

export async function getDeadStock(
  params: { window_days?: 60 | 90 } = {}
): Promise<DeadStockResponse> {
  return request<DeadStockResponse>(
    `/api/analytics/products/dead-stock${queryString(params)}`
  );
}

export async function getCategoryShare(
  range: DateRangeQuery = {}
): Promise<CategoryShareResponse> {
  return request<CategoryShareResponse>(
    `/api/analytics/categories/share${queryString(range)}`
  );
}

export async function getCategoryShareOverTime(
  params: DateRangeQuery & { grain?: TrendGrain } = {}
): Promise<CategoryShareOverTimeResponse> {
  return request<CategoryShareOverTimeResponse>(
    `/api/analytics/categories/share-over-time${queryString(params)}`
  );
}