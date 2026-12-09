import { queryString, request } from "./client";
import type { AnalyticsDataQuality, DateRangeQuery } from "./analytics";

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

export type InventoryRiskLevel = "stocked_out" | "high" | "medium" | "low" | "healthy";

export interface InventoryCategoryMetrics {
  category: string;
  stock_units: number;
  unknown_stock_records: number;
  stock_value_at_cost: string | null;
  stock_value_at_cash_retail: string | null;
  stock_value_at_gpay_retail: string | null;
  units_sold: string;
  units_per_day: string | null;
  days_of_stock: string | null;
  sell_through_percent: string | null;
}

export interface InventoryRiskRow {
  category: string;
  item: string;
  shade: string;
  stock_units: number;
  units_sold: string;
  units_per_day: string;
  days_of_stock: string;
  risk: InventoryRiskLevel;
}

export interface InventoryMetricsResponse {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  days: number;
  summary: {
    known_stock_units: number;
    unknown_stock_records: number;
    unassessable_records: number;
    units_sold: string;
    stock_turnover: string | null;
    at_risk_records: number;
  };
  categories: InventoryCategoryMetrics[];
  risk_rows: InventoryRiskRow[];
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

export interface ProductAffinityCooccurrence {
  items: string[];
  matrix: number[][];
  truncated: boolean;
  excluded_item_count: number;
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
  co_occurrence: ProductAffinityCooccurrence;
}

export interface IncomingStockResponse {
  status: string;
  available: boolean;
  total: number;
  summary: { received_units: number; unparseable_dates?: number };
  note: string | null;
  records: Array<{ date: string; item: string; shade: string; quantity: string | null; stock_before: unknown; stock_after: unknown; source_row: number }>;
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

export async function getProductAffinity(params: DateRangeQuery & {
  combination_type?: BasketCombinationType;
  search?: string;
  min_bills?: number;
} = {}): Promise<ProductAffinityResponse> {
  return request<ProductAffinityResponse>(
    `/api/analytics/product-affinity${queryString(params)}`
  );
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

export async function getInventoryMetrics(
  range: DateRangeQuery = {}
): Promise<InventoryMetricsResponse> {
  return request<InventoryMetricsResponse>(
    `/api/analytics/inventory/metrics${queryString(range)}`
  );
}

export async function getDeadStock(
  params: { window_days?: 60 | 90 } = {}
): Promise<DeadStockResponse> {
  return request<DeadStockResponse>(
    `/api/analytics/products/dead-stock${queryString(params)}`
  );
}
