import { putRequest, queryString, request } from "./client";
import type { DateRangeQuery, OverviewAnalytics } from "./analytics";

export type OperationsSettings = {
  revenue_target: number;
  profit_target: number;
  margin_target_percent: number;
  stock_cover_days: number;
  alert_window_days: number;
  daily_summary_recipients: string[];
};

export type SettingsStorage = {
  editable: boolean;
  source: "file" | "environment" | "bundled-default";
  path: string | null;
};

export type TargetProgress = {
  key: "revenue" | "profit" | "margin";
  label: string;
  actual: number | null;
  target: number;
  unit: "currency" | "percent";
  progress_percent: number | null;
  status: "on_track" | "at_risk" | "no_target" | "unavailable";
  higher_is_better: boolean;
};

export type OperationsAlert = {
  id: string;
  type: "margin" | "stock_out";
  severity: "high" | "medium";
  category: string;
  item: string;
  shade: string | null;
  actual: number;
  threshold: number;
  unit: "percent" | "days";
  message: string;
  stock_units?: number;
  units_per_day?: string;
};

export type OperationsStatus = {
  status: string;
  date_range: { start_date: string | null; end_date: string | null };
  metrics: OverviewAnalytics["metrics"];
  settings: OperationsSettings;
  settings_storage: SettingsStorage | null;
  targets: TargetProgress[];
  alerts: {
    rules: {
      margin_below_percent: number;
      stock_cover_at_or_below_days: number;
    };
    summary: {
      total: number;
      margin: number;
      stock_out: number;
      high_severity: number;
    };
    exclusions: {
      margin_without_revenue: number;
      stock_unassessable_records: number;
      stock_unknown_records: number;
    };
    alerts: OperationsAlert[];
  };
};

export type ExportResource =
  | "transactions" | "sales-issues" | "products" | "profitability"
  | "restocking" | "customers" | "suppliers" | "supplier-mappings"
  | "supplier-issues" | "overview-daily" | "overview-categories"
  | "overview-products" | "categories" | "inventory-risk"
  | "inventory-categories" | "inventory-ageing" | "product-rollup";

export function exportPath(resource: ExportResource, params: object = {}): string {
  const query = queryString(params);
  return `/api/exports/${resource}.csv${query}`;
}

export function getOperationsStatus(range: DateRangeQuery = {}): Promise<OperationsStatus> {
  return request<OperationsStatus>(`/api/operations/status${queryString(range)}`);
}

export function saveOperationsSettings(settings: OperationsSettings): Promise<{
  status: string;
  settings: OperationsSettings;
  storage: SettingsStorage;
}> {
  return putRequest("/api/operations/settings", settings);
}
