import { queryString, request } from "./client";
import type { AnalyticsDataQuality, DateRangeQuery } from "./analytics";

export interface ProfitabilityWaterfall {
  bill_count: number;
  excluded_bill_count: number;
  exclusion_reasons: {
    missing_bill_number: number;
    duplicate_bill_number: number;
    invalid_final_total: number;
    invalid_total_profit: number;
    invalid_courier_charges: number;
    invalid_gpay_charges: number;
  };
  collected_revenue: string;
  product_revenue: string;
  implied_cogs: string;
  gross_profit: string;
  matched_product_revenue: string;
  product_revenue_variance: string;
  recorded_item_profit: string;
  gross_profit_variance: string;
  courier_charges: string;
  gpay_charges: string;
  profit_after_charges: string;
  net_profit: string | null;
  net_profit_status: string;
  charges_status: string;
}

export interface ProfitabilityMarginTrend {
  grain: "daily" | "weekly" | "monthly";
  series: Array<{
    period_start: string;
    product_revenue: string;
    gross_profit: string;
    margin_percent: string | null;
    profit_after_charges: string;
  }>;
  excluded_bill_count: number;
}

export interface ProfitabilityDiscountLeakage {
  reference_basis: string;
  matched_line_count: number;
  excluded_line_count: number;
  duplicate_reference_records: number;
  exclusion_reasons: {
    missing_or_ambiguous_reference: number;
    unsupported_payment_mode: number;
    missing_or_invalid_list_price: number;
    invalid_sold_price: number;
    invalid_quantity: number;
    invalid_line_total: number;
  };
  expected_revenue: string;
  sold_revenue: string;
  discount_leakage: string;
  premium_revenue: string;
  net_variance: string;
  leakage_percent: string | null;
  products: Array<{
    category: string;
    item: string;
    shade: string;
    expected_revenue: string;
    sold_revenue: string;
    discount_leakage: string;
    premium_revenue: string;
    net_variance: string;
    leakage_percent: string | null;
    quantity_sold: string;
    line_count: number;
  }>;
}

export interface ProfitabilityMarginPareto {
  total_profit: string;
  product_count: number;
  products: Array<{
    category: string;
    item: string;
    shade: string;
    matched_product_revenue: string;
    recorded_item_profit: string;
    recorded_margin_percent: string | null;
    cumulative_profit_percent: string | null;
  }>;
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
  waterfall: ProfitabilityWaterfall;
  margin_trend: ProfitabilityMarginTrend;
  discount_leakage: ProfitabilityDiscountLeakage;
  margin_pareto: ProfitabilityMarginPareto;
  data_quality: AnalyticsDataQuality;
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
