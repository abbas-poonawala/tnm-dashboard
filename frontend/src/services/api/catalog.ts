import { request } from "./client";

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

export async function getProducts(): Promise<ProductsResponse> {
  return request<ProductsResponse>("/api/sources/products");
}

export async function getBackendHealth(): Promise<BackendHealth> {
  return request<BackendHealth>("/api/health");
}
