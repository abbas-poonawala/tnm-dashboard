import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { DateRangeQuery } from "../services/api";
import { getRangeForDays, getRangeForMonth } from "../lib/dates";
import type {
  AnalyticsDatePreset,
  GeneralDatePreset,
  MonthDatePreset,
} from "../lib/datePresets";

type AnalyticsDateRangeContextValue = {
  preset: AnalyticsDatePreset;
  range: DateRangeQuery;
  key: string;
  setPreset: (preset: AnalyticsDatePreset) => void;
};

const AnalyticsDateRangeContext =
  createContext<AnalyticsDateRangeContextValue | undefined>(undefined);

const rollingDays: Record<Exclude<GeneralDatePreset, "all">, number> = {
  today: 1,
  "7d": 7,
  "30d": 30,
  "60d": 60,
  "90d": 90,
  "365d": 365,
};

function isMonthPreset(preset: AnalyticsDatePreset): preset is MonthDatePreset {
  return preset.startsWith("month-");
}

function getRange(preset: AnalyticsDatePreset): DateRangeQuery {
  if (preset === "all") return {};
  if (isMonthPreset(preset)) {
    return getRangeForMonth(Number(preset.slice("month-".length)));
  }
  return getRangeForDays(rollingDays[preset]);
}

export function AnalyticsDateRangeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [preset, setPreset] = useState<AnalyticsDatePreset>("30d");
  const range = useMemo(() => getRange(preset), [preset]);
  const key = `${preset}:${range.start_date ?? ""}:${range.end_date ?? ""}`;

  return (
    <AnalyticsDateRangeContext.Provider
      value={{ preset, range, key, setPreset }}
    >
      {children}
    </AnalyticsDateRangeContext.Provider>
  );
}

export function useAnalyticsDateRange(): AnalyticsDateRangeContextValue {
  const context = useContext(AnalyticsDateRangeContext);
  if (!context) {
    throw new Error(
      "useAnalyticsDateRange must be used within AnalyticsDateRangeProvider."
    );
  }
  return context;
}
