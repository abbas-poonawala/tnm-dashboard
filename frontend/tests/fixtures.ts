import type { Page, Route } from "@playwright/test";

const quality = {
  duplicate_bill_numbers: 0,
  orphan_bill_item_rows: 0,
  reconciliation_warning_count: 0,
  unmatched_catalog_item_rows: 0,
  unparseable_bill_date_rows: 0,
  unparseable_matched_item_date_rows: 0,
  invalid_product_total_rows: 0,
  invalid_recorded_profit_rows: 0,
  invalid_quantity_rows: 0,
};

const customerQuality = {
  customer_records: 0,
  unique_customers: 0,
  duplicate_customer_ids: 0,
  duplicate_customer_records: 0,
  missing_customer_ids: 0,
  transactions_missing_customer_id: 0,
  transactions_unknown_customer_id: 0,
  transactions_duplicate_customer_id: 0,
  transactions_invalid_date: 0,
  transactions_missing_bill_number: 0,
  transactions_duplicate_bill_number: 0,
  transactions_invalid_total: 0,
};

const metrics = {
  collected_revenue: "0",
  matched_product_revenue: "0",
  recorded_item_profit: "0",
  bill_count: 0,
  units_sold: "0",
  items_per_bill: "0.00",
  average_collected_bill_value: "0.00",
};
const range = { start_date: "2026-11-08", end_date: "2026-12-07" };
const overview = {
  status: "ok",
  date_range: range,
  metrics,
  daily_trend: [],
  category_breakdown: [],
  top_products: [],
  data_quality: quality,
};
const colourOfWeek = {
  status: "ok",
  reason: "Colour of the Week",
  date_range: range,
  summary: {
    line_count: 2,
    bill_count: 2,
    variant_count: 1,
    units_sold: "3",
    matched_product_revenue: "260",
    recorded_item_profit: "50",
    recorded_margin_percent: "19.23",
    revenue_share_percent: "70.27",
    average_revenue_per_bill: "130.00",
  },
  colours: [{
    category: "Yarn",
    sub_category: "Cotton",
    item: "Cotton Comfy",
    shade: "4",
    matched_product_revenue: "260",
    recorded_item_profit: "50",
    recorded_margin_percent: "19.23",
    quantity_sold: "3",
    bill_count: 2,
    line_count: 2,
  }],
  data_quality: {
    unmatched_catalog_item_rows: 0,
    invalid_product_total_rows: 0,
    invalid_recorded_profit_rows: 0,
    invalid_quantity_rows: 0,
  },
};
const catalogue = {
  status: "ok",
  summary: {
    registered_items: 0,
    products_found: 0,
    missing_hooks_tabs: 0,
    unregistered_hooks_tabs: 0,
  },
  issues: { missing_hooks_tabs: [], unregistered_hooks_tabs: [] },
  header_issues: [],
  invalid_data_types: [],
  data_quality_warnings: [],
  valuation_summary: {
    product_count: 0,
    hook_stock_units: 0,
    zero_hook_stock_records: 0,
    alert_records: 0,
    total_stock_units: 0,
    known_total_stock_units: 0,
    unknown_stock_records: 0,
    stock_value_at_cost: "0",
    known_stock_value_at_cost: "0",
    cost_valued_records: 0,
    unvalued_stock_records: 0,
    cost_price_available_count: 0,
    missing_cost_price_count: 0,
    cost_price_coverage_percent: null,
    stock_value_at_cash_retail: "0",
    known_stock_value_at_cash_retail: "0",
    cash_retail_valued_records: 0,
    cash_retail_unvalued_records: 0,
    stock_value_at_gpay_retail: "0",
    known_stock_value_at_gpay_retail: "0",
    gpay_retail_valued_records: 0,
    gpay_retail_unvalued_records: 0,
    missing_packet_size_count: 0,
    unmatched_profit_record_count: 0,
    ambiguous_profit_match_count: 0,
  },
  products: [],
};
const operations = {
  status: "ok",
  date_range: range,
  metrics,
  settings: {
    revenue_target: 1_000_000,
    profit_target: 300_000,
    margin_target_percent: 40,
    stock_cover_days: 14,
  },
  targets: [
    {
      key: "revenue",
      label: "Collected revenue",
      actual: 120242.5,
      target: 1000000,
      unit: "currency",
      progress_percent: 12,
      status: "at_risk",
      higher_is_better: true,
    },
    {
      key: "profit",
      label: "Recorded item profit",
      actual: 0,
      target: 300000,
      unit: "currency",
      progress_percent: 0,
      status: "at_risk",
      higher_is_better: true,
    },
    {
      key: "margin",
      label: "Recorded gross margin",
      actual: null,
      target: 40,
      unit: "percent",
      progress_percent: null,
      status: "unavailable",
      higher_is_better: true,
    },
  ],
  alerts: {
    rules: { margin_below_percent: 0, stock_cover_at_or_below_days: 0 },
    summary: { total: 0, margin: 0, stock_out: 0, high_severity: 0 },
    exclusions: {
      margin_without_revenue: 0,
      stock_unassessable_records: 0,
      stock_unknown_records: 0,
    },
    alerts: [],
  },
};
const restockingData = {
  status: "ok",
  total: 0,
  limit: 1,
  offset: 0,
  items: [],
  data_quality_warnings: [],
};
const restockingAnalysis = {
  status: "ok",
  as_of: "2026-12-07",
  date_range: range,
  days: 30,
  settings: {
    threshold: 2,
    lead_time_days: 7,
    cover_days: 14,
    safety_days: 3,
    dead_stock_days: 90,
  },
  summary: {
    low_stock_items: 0,
    hook_low: 0,
    loft_low: 0,
    bhiwandi_low: 0,
    all_low: 0,
    unknown_stock: 0,
    restock_now: 0,
    move_stock: 0,
    small_refill: 0,
    review: 0,
    suggested_units: 0,
    estimated_cost: "0",
  },
  categories: [],
  recommendations: [],
  data_quality: quality,
  data_quality_warnings: [],
};
const categories = {
  status: "ok",
  date_range: range,
  summary: { category_count: 0, product_count: 0, variant_count: 0 },
  categories: [],
  data_quality: quality,
};
const share = {
  status: "ok",
  date_range: range,
  total_revenue: "0",
  categories: [],
  data_quality: quality,
};
const shareTrend = {
  status: "ok",
  date_range: range,
  grain: "monthly",
  series: [],
  data_quality: quality,
};
const productAnalytics = {
  status: "ok",
  date_range: range,
  total: 0,
  limit: 100,
  offset: 0,
  available_categories: [],
  available_items: [],
  products: [],
  data_quality: quality,
};
const productRollup = {
  status: "ok",
  date_range: range,
  level: "item",
  days: 30,
  rows: [],
  data_quality: quality,
};
const topProducts = {
  status: "ok",
  date_range: range,
  metric: "revenue",
  top: [],
  bottom: [],
  data_quality: quality,
};
const productMargin = {
  status: "ok",
  date_range: range,
  level: "product",
  rows: [],
  data_quality: quality,
};
const marginVolume = {
  status: "ok",
  date_range: range,
  median_units: null,
  median_margin_percent: null,
  products: [],
  data_quality: quality,
};
const pareto = {
  status: "ok",
  date_range: range,
  products: [],
  data_quality: quality,
};
const velocity = {
  status: "ok",
  date_range: range,
  days: 30,
  products: [],
  data_quality: quality,
};
const inventoryMetrics = {
  status: "ok",
  date_range: range,
  days: 30,
  summary: {
    known_stock_units: 0,
    unknown_stock_records: 0,
    unassessable_records: 0,
    units_sold: "0",
    stock_turnover: null,
    at_risk_records: 0,
  },
  categories: [],
  risk_rows: [],
  data_quality: quality,
};
const deadStock = {
  status: "ok",
  window_days: 90,
  products: [],
  data_quality: quality,
};
const ageing = {
  status: "ok",
  as_of: "2026-12-07",
  products: [],
  data_quality: quality,
};
const incoming = {
  status: "ok",
  available: false,
  total: 0,
  summary: { received_units: 0 },
  note: null,
  records: [],
};
const affinity = {
  status: "ok",
  date_range: range,
  combination_type: "popular_pairs",
  summary: {
    bill_count: 0,
    combination_count: 0,
    recommendation_count: 0,
    excluded_duplicate_bill_numbers: 0,
    minimum_bills: 3,
    skipped_large_bills: 0,
    truncated: false,
  },
  combinations: [],
  recommendations: [],
  co_occurrence: { items: [], matrix: [], truncated: false, excluded_item_count: 0 },
};
const profitability = {
  status: "ok",
  date_range: range,
  summary: {
    matched_product_revenue: "0",
    recorded_item_profit: "0",
    recorded_margin_percent: null,
    line_count: 0,
    profitable_line_count: 0,
    loss_line_count: 0,
  },
  total: 0,
  limit: 100,
  offset: 0,
  products: [],
  waterfall: {
    bill_count: 0,
    excluded_bill_count: 0,
    exclusion_reasons: {
      missing_bill_number: 0,
      duplicate_bill_number: 0,
      invalid_final_total: 0,
      invalid_total_profit: 0,
      invalid_courier_charges: 0,
      invalid_gpay_charges: 0,
    },
    collected_revenue: "0",
    product_revenue: "0",
    implied_cogs: "0",
    gross_profit: "0",
    matched_product_revenue: "0",
    product_revenue_variance: "0",
    recorded_item_profit: "0",
    gross_profit_variance: "0",
    courier_charges: "0",
    gpay_charges: "0",
    profit_after_charges: "0",
    net_profit: null,
    net_profit_status: "unavailable",
    charges_status: "unavailable",
  },
  margin_trend: { grain: "daily", series: [], excluded_bill_count: 0 },
  discount_leakage: {
    reference_basis: "",
    matched_line_count: 0,
    excluded_line_count: 0,
    duplicate_reference_records: 0,
    exclusion_reasons: {
      missing_or_ambiguous_reference: 0,
      unsupported_payment_mode: 0,
      missing_or_invalid_list_price: 0,
      invalid_sold_price: 0,
      invalid_quantity: 0,
      invalid_line_total: 0,
    },
    expected_revenue: "0",
    sold_revenue: "0",
    discount_leakage: "0",
    premium_revenue: "0",
    net_variance: "0",
    leakage_percent: null,
    products: [],
  },
  margin_pareto: { total_profit: "0", product_count: 0, products: [] },
  data_quality: quality,
};
const trendChange = { change: null, percent: null };
const trends = {
  status: "ok",
  grain: "daily",
  date_range: range,
  latest_complete_period: null,
  series: [],
  yoy_series: [],
  seasonality: [],
  weekday_totals: [],
  courier_charges: "0",
  gpay_charges: "0",
  profit_per_bill: "0",
  gross_margin_percent: null,
  daily_revenue_series: [],
  festivals: [],
  period_change: {
    bill_count: trendChange,
    collected_revenue: trendChange,
    matched_product_revenue: trendChange,
    recorded_item_profit: trendChange,
    items_per_bill: trendChange,
    average_bill_value: trendChange,
    units_sold: trendChange,
  },
  payment_mix: [],
  weekday_hour_heatmap: [],
  data_quality: quality,
};
const customers = {
  status: "ok",
  summary: {
    customer_count: 0,
    unique_customer_count: 0,
    duplicate_customer_ids: 0,
    rows_missing_customer_id: 0,
  },
  total: 0,
  limit: 100,
  offset: 0,
  customers: [],
};
const segments = {
  status: "ok",
  date_range: range,
  grain: "daily",
  summary: {
    active_customers: 0,
    new_customers: 0,
    returning_customers: 0,
    unclassified_customers: 0,
    repeat_customers: 0,
    repeat_rate_percent: null,
    average_frequency: null,
    average_clv: null,
  },
  activity: [],
  frequency_histogram: [],
  clv_histogram: [],
  rfm_segments: [],
  rfm_points: [],
  data_quality: customerQuality,
};
const cohorts = {
  status: "ok",
  as_of_date: null,
  retention_months: 0,
  total_customer_count: 0,
  cohort_customer_count: 0,
  excluded_customer_count: 0,
  exclusion_reasons: {
    missing_first_visit: 0,
    invalid_first_visit: 0,
    first_visit_after_as_of: 0,
  },
  cohorts: [],
  data_quality: customerQuality,
};
const lapsed = {
  status: "ok",
  as_of_date: null,
  threshold_days: 90,
  total: 0,
  customers: [],
  exclusion_reasons: {
    missing_last_visit: 0,
    invalid_last_visit: 0,
    future_last_visit: 0,
  },
  data_quality: customerQuality,
};
const concentration = {
  status: "ok",
  as_of_date: null,
  total_customer_count: 0,
  included_customer_count: 0,
  excluded_customer_count: 0,
  total_revenue: "0",
  top_10_percent_revenue_share: null,
  top_20_percent_revenue_share: null,
  gini_coefficient: null,
  points: [],
  data_quality: customerQuality,
};
const suppliers = {
  status: "ok",
  summary: {
    supplier_count: 0,
    article_mapping_count: 0,
    duplicate_mapping_groups: 0,
    issue_count: 0,
  },
  suppliers: [],
  article_mappings: [],
  issues: [],
};
const salesSummary = {
  status: "ok",
  read_only: true,
  record_counts: {},
  issue_count: 0,
  severity_counts: {},
  issue_type_counts: {},
  sales: {
    collected_revenue: "0",
    product_revenue_all_item_rows: "0",
    product_revenue_matched_bills: "0",
    recorded_item_profit: "0",
    bills_with_valid_final_totals: 0,
  },
  reconciliation: {
    checked: 0,
    matched: 0,
    with_residual: 0,
    not_comparable: 0,
    total_absolute_residual: "0",
    maximum_absolute_residual: "0",
    status_counts: {},
  },
  profit_reconciliation: {
    checked: 0,
    mismatch_count: 0,
    missing_bill_profit: 0,
    missing_item_profit: 0,
  },
  other_checks: {},
  headers: {},
};
const transactions = {
  status: "ok",
  total: 0,
  overall_total: 0,
  limit: 25,
  offset: 0,
  available_payment_modes: [],
  transactions: [],
};
const salesIssues = { status: "ok", count: 0, issues: [] };
const restockLog = {
  status: "ok",
  sheet_name: "Restock Log",
  available: true,
  write_enabled: false,
  total: 0,
  summary: { pending: 0, restocked: 0, duplicates: 0, invalid_rows: 0 },
  records: [],
  warnings: [],
};

export function apiResponse(path: string): unknown {
  switch (path) {
    case "/api/health": return { status: "healthy", service: "TNM Backend" };
    case "/api/sources/registry": return { status: "ok", sources: [] };
    case "/api/sources/products": return catalogue;
    case "/api/analytics/overview": return overview;
    case "/api/analytics/colour-of-the-week": return colourOfWeek;
    case "/api/analytics/restocking": return restockingData;
    case "/api/analytics/restocking/analysis": return restockingAnalysis;
    case "/api/analytics/restocking/log": return restockLog;
    case "/api/operations/status": return operations;
    case "/api/analytics/categories": return categories;
    case "/api/analytics/categories/share": return share;
    case "/api/analytics/categories/share-over-time": return shareTrend;
    case "/api/analytics/products": return productAnalytics;
    case "/api/analytics/products/rollup": return productRollup;
    case "/api/analytics/products/top": return topProducts;
    case "/api/analytics/products/margin": return productMargin;
    case "/api/analytics/products/margin-volume": return marginVolume;
    case "/api/analytics/products/pareto": return pareto;
    case "/api/analytics/products/velocity": return velocity;
    case "/api/analytics/products/dead-stock": return deadStock;
    case "/api/analytics/inventory/metrics": return inventoryMetrics;
    case "/api/analytics/inventory/ageing": return ageing;
    case "/api/analytics/incoming-stock": return incoming;
    case "/api/analytics/product-affinity": return affinity;
    case "/api/analytics/profitability": return profitability;
    case "/api/analytics/trends": return trends;
    case "/api/customers": return customers;
    case "/api/customers/analytics/segments": return segments;
    case "/api/customers/analytics/cohorts": return cohorts;
    case "/api/customers/analytics/lapsed": return lapsed;
    case "/api/customers/analytics/concentration": return concentration;
    case "/api/suppliers": return suppliers;
    case "/api/sales/summary": return salesSummary;
    case "/api/sales/transactions": return transactions;
    case "/api/sales/issues": return salesIssues;
    default: return { status: "ok" };
  }
}

export async function mockAppApis(
  page: Page,
  overrides: Record<string, unknown> = {},
) {
  await page.route((url) => url.pathname.startsWith("/api/"), async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(overrides[path] ?? apiResponse(path)),
    });
  });
}
