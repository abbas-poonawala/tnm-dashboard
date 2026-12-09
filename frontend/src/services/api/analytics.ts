import { queryString, request } from "./client";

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

export async function getStockAgeing(): Promise<StockAgeingResponse> {
  return request<StockAgeingResponse>("/api/analytics/inventory/ageing");
}
