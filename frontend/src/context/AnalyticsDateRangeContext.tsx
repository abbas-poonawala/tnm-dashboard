import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { DateRangeQuery } from "../services/api";

export type AnalyticsDatePreset = "30d" | "90d" | "365d" | "all";

type AnalyticsDateRangeContextValue = {
  preset: AnalyticsDatePreset;
  range: DateRangeQuery;
  key: string;
  setPreset: (preset: AnalyticsDatePreset) => void;
};

const AnalyticsDateRangeContext =
  createContext<AnalyticsDateRangeContextValue | undefined>(undefined);

function localIsoDate(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getRange(preset: AnalyticsDatePreset): DateRangeQuery {
  if (preset === "all") return {};
  const days = preset === "30d" ? 30 : preset === "90d" ? 90 : 365;
  const end = new Date();
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  start.setDate(start.getDate() - days + 1);
  return {
    start_date: localIsoDate(start),
    end_date: localIsoDate(end),
  };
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
