import { useCallback, useMemo } from "react";
import { useApiResource } from "../../hooks/useApiResource";
import { analyticsQualityWarnings } from "../../lib/format";
import { getMonthToDateRanges } from "../../lib/dates";
import { getTrends } from "../../services/api";
import { buildTrendChartData, summarizeTrends } from "./trendsData";

export function useTrendsData() {
  const grain = "monthly";
  const monthRanges = useMemo(() => getMonthToDateRanges(), []);
  const currentKey = `${monthRanges.current.start_date}:${monthRanges.current.end_date}:${grain}`;
  const previousKey = `${monthRanges.previous.start_date}:${monthRanges.previous.end_date}:${grain}`;
  const fetchCurrent = useCallback(() => getTrends({ ...monthRanges.current, grain }), [grain, monthRanges]);
  const fetchPrevious = useCallback(() => getTrends({ ...monthRanges.previous, grain }), [grain, monthRanges]);
  const resource = useApiResource(`analytics-trends-current:${currentKey}`, fetchCurrent);
  const previousResource = useApiResource(`analytics-trends-previous:${previousKey}`, fetchPrevious);

  const data = resource.data?.grain === grain
    && resource.data.date_range.start_date === monthRanges.current.start_date
    && resource.data.date_range.end_date === monthRanges.current.end_date
    ? resource.data
    : null;
  const previousData = previousResource.data?.grain === grain
    && previousResource.data.date_range.start_date === monthRanges.previous.start_date
    && previousResource.data.date_range.end_date === monthRanges.previous.end_date
    ? previousResource.data
    : null;

  return {
    monthRanges,
    resource,
    previousResource,
    data,
    previousData,
    currentSummary: summarizeTrends(data),
    previousSummary: summarizeTrends(previousData),
    warnings: data ? analyticsQualityWarnings(data.data_quality) : [],
    chartData: useMemo(() => buildTrendChartData(data, previousData), [data, previousData]),
  };
}

export type TrendsData = ReturnType<typeof useTrendsData>;
