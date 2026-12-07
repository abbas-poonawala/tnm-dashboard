export const GROSS_MARGIN_TARGET_PERCENT = 40;
export const DEAD_STOCK_WINDOW_OPTIONS = [60, 90] as const;
export const DEFAULT_DEAD_STOCK_WINDOW = 90;
export type QuadrantMode = "median" | "fixed";

const STORAGE_KEY = "tnm-dashboard:settings";

export type DashboardSettings = {
  marginTarget: number;
  deadStockWindow: 60 | 90;
  quadrantMode: QuadrantMode;
  fixedMarginCut: number;
  fixedVolumeCut: number;
};

export const defaultSettings: DashboardSettings = {
  marginTarget: GROSS_MARGIN_TARGET_PERCENT,
  deadStockWindow: DEFAULT_DEAD_STOCK_WINDOW,
  quadrantMode: "median",
  fixedMarginCut: 40,
  fixedVolumeCut: 0,
};

export function loadSettings(): DashboardSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? { ...defaultSettings, ...JSON.parse(raw) } : defaultSettings;
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: DashboardSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked; settings apply for this session only.
  }
}