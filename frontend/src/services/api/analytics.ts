import { postRequest, queryString, request } from "./client";

export * from "./profitability";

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

export interface ColourOfWeekRow {
  category: string;
  sub_category: string | null;
  item: string;
  shade: string;
  matched_product_revenue: string;
  recorded_item_profit: string;
  recorded_margin_percent: string | null;
  quantity_sold: string;
  bill_count: number;
  line_count: number;
}

export interface ColourOfWeekResponse {
  status: string;
  reason: string;
  date_range: { start_date: string | null; end_date: string | null };
  summary: {
    line_count: number;
    bill_count: number;
    variant_count: number;
    units_sold: string;
    matched_product_revenue: string;
    recorded_item_profit: string;
    recorded_margin_percent: string | null;
    revenue_share_percent: string | null;
    average_revenue_per_bill: string | null;
  };
  colours: ColourOfWeekRow[];
  data_quality: {
    unmatched_catalog_item_rows: number;
    invalid_product_total_rows: number;
    invalid_recorded_profit_rows: number;
    invalid_quantity_rows: number;
  };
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

export type RestockRecommendation =
  | "restock_now"
  | "move_stock"
  | "small_refill"
  | "review"
  | "no_action";

export interface RestockAnalysisRow {
  key: string;
  category: string;
  sub_category: string | null;
  item: string;
  shade: string;
  barcode: string | null;
  alerts: string | null;
  hook_stock: number;
  upind: number;
  uppack: number;
  hook_bhiwandi: number;
  packet_size: number | null;
  loft_units: number | null;
  bhiwandi_units: number | null;
  total_stock_units: number | null;
  incoming_units: number;
  low_locations: string[];
  low_status: string;
  suggested_source: "none" | "loft" | "bhiwandi" | "loft_or_bhiwandi" | "supplier" | "review";
  source_reason: string;
  supplier: string | null;
  units_sold: number;
  lifetime_units_sold: number;
  units_per_day: string | null;
  days_of_stock: string | null;
  last_sale_date: string | null;
  age_days: number | null;
  is_dead_stock: boolean;
  recommendation: RestockRecommendation;
  recommendation_reason: string;
  suggested_quantity: number;
  estimated_cost: string | null;
  warnings: string[];
}

export interface RestockAnalysisResponse {
  status: string;
  as_of: string;
  date_range: { start_date: string | null; end_date: string | null };
  days: number;
  settings: {
    threshold: number;
    lead_time_days: number;
    cover_days: number;
    safety_days: number;
    dead_stock_days: number;
  };
  summary: {
    low_stock_items: number;
    hook_low: number;
    loft_low: number;
    bhiwandi_low: number;
    all_low: number;
    unknown_stock: number;
    restock_now: number;
    move_stock: number;
    small_refill: number;
    review: number;
    suggested_units: number;
    estimated_cost: string | null;
  };
  categories: Array<{
    category: string;
    total: number;
    hook_low: number;
    loft_low: number;
    bhiwandi_low: number;
    critical: number;
    items: RestockAnalysisRow[];
  }>;
  recommendations: RestockAnalysisRow[];
  data_quality: AnalyticsDataQuality;
  data_quality_warnings: string[];
}

export async function getRestockAnalysis(
  params: DateRangeQuery & {
    search?: string;
    category?: string;
    threshold?: number;
    lead_time_days?: number;
    cover_days?: number;
    safety_days?: number;
    dead_stock_days?: number;
  } = {},
): Promise<RestockAnalysisResponse> {
  return request<RestockAnalysisResponse>(
    `/api/analytics/restocking/analysis${queryString(params)}`,
  );
}

export interface RestockLogRecord {
  row_number: number;
  key: string | null;
  item: string;
  shade: string;
  barcode: string;
  restock_from: string;
  date: string;
  time: string;
  notes: string;
  current_quantity: number | string | null;
  restocked: boolean;
  restocked_raw: string;
  duplicate: boolean;
}

export interface RestockLogResponse {
  status: string;
  sheet_name: string;
  available: boolean;
  write_enabled: boolean;
  total: number;
  summary: {
    pending: number;
    restocked: number;
    duplicates: number;
    invalid_rows: number;
  };
  records: RestockLogRecord[];
  warnings: string[];
}

export interface RestockLogSaveItem {
  item: string;
  shade: string;
  barcode: string;
  restock_from: string;
  date: string;
  notes: string;
  current_quantity: number;
  restocked: boolean;
}

export interface RestockDuplicate {
  index: number;
  item: string;
  shade: string;
  barcode: string;
  reason: string;
  matches: Array<{
    row_number: number | null;
    restocked: boolean;
    restock_from: string;
  }>;
}

export interface RestockLogSaveResponse {
  status: "saved" | "duplicates";
  saved_count: number;
  duplicate_count: number;
  duplicates: RestockDuplicate[];
  message: string;
}

export async function getRestockLog(): Promise<RestockLogResponse> {
  return request<RestockLogResponse>("/api/analytics/restocking/log");
}

export async function saveRestockLog(
  items: RestockLogSaveItem[],
): Promise<RestockLogSaveResponse> {
  return postRequest<RestockLogSaveResponse>("/api/analytics/restocking/log", { items });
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

export async function getColourOfWeek(
  range: DateRangeQuery = {}
): Promise<ColourOfWeekResponse> {
  return request<ColourOfWeekResponse>(
    `/api/analytics/colour-of-the-week${queryString(range)}`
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
