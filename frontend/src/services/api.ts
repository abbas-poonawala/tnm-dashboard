
const API_BASE_URL = "http://127.0.0.1:8000";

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
  header_issues: unknown[];
  invalid_data_types: unknown[];
  data_quality_warnings: string[];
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
  };
  duplicates: {
    shades: unknown[];
    barcodes: unknown[];
  };
  missing_fields: {
    cash_price: unknown[];
    hook_stock: unknown[];
    packet_size: unknown[];
  };
  source_fields: Record<string, unknown>;
  invalid_headers: unknown[];
  invalid_data_types: unknown[];
  dewdrop_original_shade_numbers: {
    records: number;
    available: number;
    missing: unknown[];
    warnings: string[];
  };
  catalogue_issues: Record<string, unknown>;
}

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`);

  if (!response.ok) {
    throw new Error(
      `TNM API error (${response.status}): ${response.statusText}`
    );
  }

  return response.json() as Promise<T>;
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
