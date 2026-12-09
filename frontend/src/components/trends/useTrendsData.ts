import { useCallback, useMemo } from "react";
import { useApiResource } from "../../hooks/useApiResource";
import { analyticsQualityWarnings } from "../../lib/format";
import { getMonthToDateRanges, getPreviousRange } from "../../lib/dates";
import { useAnalyticsDateRange } from "../../context/AnalyticsDateRangeContext";
import { getTrends, type DateRangeQuery, type TrendsResponse } from "../../services/api";
import {
  buildTrendChartData,
  getTrendGrain,
  summarizeTrends,
  trendPeriodLabels,
  type TrendsMode,
} from "./trendsData";

function matchesRange(data: TrendsResponse | null, range: DateRangeQuery, grain: string) {
  return data?.grain === grain
    && data.date_range.start_date === (range.start_date ?? null)
    && data.date_range.end_date === (range.end_date ?? null);
}

export function useTrendsData(mode: TrendsMode) {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const monthRanges = useMemo(() => getMonthToDateRanges(), []);
  const selectedPreviousRange = useMemo(() => getPreviousRange(range), [range]);
  const ranges = useMemo(() => (
    mode === "mtd"
      ? monthRanges
      : { current: range, previous: selectedPreviousRange }
  ), [mode, monthRanges, range, selectedPreviousRange]);
  const grain = getTrendGrain(ranges.current);
  const periodLabel = trendPeriodLabels[grain];
  const currentKey = `${mode}:${rangeKey}:${ranges.current.start_date}:${ranges.current.end_date}:${grain}`;
  const previousKey = `${mode}:${rangeKey}:${ranges.previous?.start_date}:${ranges.previous?.end_date}:${grain}`;
  const fetchCurrent = useCallback(
    () => getTrends({ ...ranges.current, grain }),
    [grain, ranges]
  );
  const fetchPrevious = useCallback(
    () => ranges.previous
      ? getTrends({ ...ranges.previous, grain })
      : Promise.resolve(null),
    [grain, ranges]
  );
  const resource = useApiResource(`analytics-trends-current:${currentKey}`, fetchCurrent);
  const previousResource = useApiResource<TrendsResponse | null>(
    `analytics-trends-previous:${previousKey}`,
    fetchPrevious,
    ranges.previous !== null
  );

  const data = matchesRange(resource.data, ranges.current, grain) ? resource.data : null;
  const previousData = ranges.previous && matchesRange(previousResource.data, ranges.previous, grain)
    ? previousResource.data
    : null;

  return {
    mode,
    grain,
    periodLabel,
    ranges,
    resource,
    previousResource,
    data,
    previousData,
    currentSummary: summarizeTrends(data),
    previousSummary: summarizeTrends(previousData),
    warnings: data ? analyticsQualityWarnings(data.data_quality) : [],
    chartData: useMemo(
      () => buildTrendChartData(data, previousData, mode),
      [data, previousData, mode]
    ),
  };
}

export type TrendsData = ReturnType<typeof useTrendsData>;
