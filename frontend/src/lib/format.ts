import type { AnalyticsDataQuality } from "../services/api";

export function formatCurrency(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount)) return "—";
  return `₹${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCount(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? amount.toLocaleString("en-IN") : "—";
}

export function formatItemShade(item: string, shade?: string | null): string {
  const normalizedShade = shade?.trim();
  return normalizedShade ? `${item} ${normalizedShade}` : item;
}

export function kpiChange(
  current: string | number | null | undefined,
  previous: string | number | null | undefined
) {
  if (current === null || current === undefined || previous === null || previous === undefined) {
    return {
      trend: "No comparison available",
      trendDirection: "neutral" as const,
    };
  }
  const currentValue = Number(current);
  const previousValue = Number(previous);
  if (!Number.isFinite(currentValue) || !Number.isFinite(previousValue)) {
    return {
      trend: "No comparison available",
      trendDirection: "neutral" as const,
    };
  }
  if (previousValue === 0) {
    return {
      trend: "No previous-period baseline",
      trendDirection: "neutral" as const,
    };
  }
  const change = ((currentValue - previousValue) / Math.abs(previousValue)) * 100;
  return {
    trend: `${change > 0 ? "+" : ""}${change.toFixed(1)}% vs previous`,
    trendDirection:
      change > 0 ? ("up" as const) : change < 0 ? ("down" as const) : ("neutral" as const),
  };
}

export function analyticsQualityWarnings(
  quality: AnalyticsDataQuality | undefined
): string[] {
  if (!quality) return [];
  const labels: Array<[keyof AnalyticsDataQuality, string]> = [
    ["duplicate_bill_numbers", "Duplicate bill numbers"],
    ["orphan_bill_item_rows", "Orphan or unmatched bill-item rows"],
    ["reconciliation_warning_count", "Bill reconciliation warnings"],
    ["unmatched_catalog_item_rows", "Items not matched to the catalogue"],
    ["unparseable_bill_date_rows", "Bills with unparseable dates"],
    ["unparseable_matched_item_date_rows", "Matched items with unparseable dates"],
    ["invalid_product_total_rows", "Items with invalid recorded revenue"],
    ["invalid_recorded_profit_rows", "Items with invalid recorded profit"],
    ["invalid_quantity_rows", "Items with invalid quantities"],
  ];
  return labels
    .filter(([key]) => quality[key] > 0)
    .map(([key, label]) => `${label}: ${quality[key].toLocaleString("en-IN")}.`);
}

export function mergeWarnings(...groups: string[][]): string[] {
  return Array.from(new Set(groups.flat()));
}
