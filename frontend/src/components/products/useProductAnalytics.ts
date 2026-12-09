import { useCallback, useMemo, useState } from "react";
import { useAnalyticsDateRange } from "../../context/AnalyticsDateRangeContext";
import { useApiResource } from "../../hooks/useApiResource";
import { useFilteredRows } from "../../hooks/useFilteredRows";
import {
  analyticsQualityWarnings,
  formatItemShade,
  mergeWarnings,
} from "../../lib/format";
import {
  getPareto,
  getProductAnalytics,
  getProductMargin,
  getProductRollup,
  type ProductAnalyticsRow,
  type ProductLevel,
  type ProductRollupLevel,
} from "../../services/api";

export function useProductAnalytics() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const [analyticsCategory, setAnalyticsCategory] = useState("all");
  const [analyticsItemDraft, setAnalyticsItemDraft] = useState("");
  const [analyticsItem, setAnalyticsItem] = useState("");
  const [analyticsOffset, setAnalyticsOffset] = useState(0);
  const [marginLevel, setMarginLevel] = useState<ProductLevel>("product");
  const [rollupLevel, setRollupLevel] = useState<ProductRollupLevel>("item");
  const [selectedAnalyticsProduct, setSelectedAnalyticsProduct] =
    useState<ProductAnalyticsRow | null>(null);

  const analyticsResource = useApiResource(
    `analytics-products:${rangeKey}:${analyticsCategory}:${analyticsItem}:${analyticsOffset}`,
    useCallback(
      () => getProductAnalytics({
        ...range,
        category: analyticsCategory === "all" ? undefined : analyticsCategory,
        item: analyticsItem || undefined,
        limit: 100,
        offset: analyticsOffset,
      }),
      [range, analyticsCategory, analyticsItem, analyticsOffset]
    )
  );
  const paretoResource = useApiResource(
    `pareto:${rangeKey}`,
    useCallback(() => getPareto(range), [range])
  );
  const marginResource = useApiResource(
    `product-margin:${rangeKey}:${marginLevel}`,
    useCallback(() => getProductMargin({ ...range, level: marginLevel }), [range, marginLevel])
  );
  const rollupResource = useApiResource(
    `product-rollup:${rangeKey}:${rollupLevel}`,
    useCallback(() => getProductRollup({ ...range, level: rollupLevel }), [range, rollupLevel])
  );

  const paretoRows = useMemo(
    () => (paretoResource.data?.products ?? []).map((row) => ({
      name: formatItemShade(row.item, row.shade),
      value: Number(row.matched_product_revenue),
      cumulative: row.cumulative_percent === null ? null : Number(row.cumulative_percent),
    })),
    [paretoResource.data]
  );
  const paretoFilter = useFilteredRows(paretoRows);
  const marginRows = useMemo(
    () => (marginResource.data?.rows ?? []).map((row) => ({
      name: row.name,
      tooltipLabel: formatItemShade(row.name, row.shade),
      value: row.margin_percent === null ? null : Number(row.margin_percent),
    })),
    [marginResource.data]
  );
  const marginFilter = useFilteredRows(marginRows);
  const rollupRows = useMemo(
    () => rollupResource.data?.rows ?? [],
    [rollupResource.data]
  );
  const scatterRows = useMemo(
    () => rollupRows
      .filter((row) => row.recorded_margin_percent !== null && Number(row.matched_product_revenue) > 0)
      .map((row) => ({
        ...row,
        name: formatItemShade(row.item, row.shade),
        revenue: Number(row.matched_product_revenue),
        margin: Number(row.recorded_margin_percent),
      })),
    [rollupRows]
  );

  const productAnalytics = analyticsResource.data;
  const warnings = useMemo(
    () => mergeWarnings(
      productAnalytics ? analyticsQualityWarnings(productAnalytics.data_quality) : [],
      paretoResource.data ? analyticsQualityWarnings(paretoResource.data.data_quality) : [],
      marginResource.data ? analyticsQualityWarnings(marginResource.data.data_quality) : [],
      rollupResource.data ? analyticsQualityWarnings(rollupResource.data.data_quality) : []
    ),
    [productAnalytics, paretoResource.data, marginResource.data, rollupResource.data]
  );

  return {
    analyticsCategory,
    setAnalyticsCategory,
    analyticsItemDraft,
    setAnalyticsItemDraft,
    analyticsItem,
    setAnalyticsItem,
    analyticsOffset,
    setAnalyticsOffset,
    marginLevel,
    setMarginLevel,
    rollupLevel,
    setRollupLevel,
    selectedAnalyticsProduct,
    setSelectedAnalyticsProduct,
    analyticsResource,
    productAnalytics,
    paretoResource,
    paretoData: paretoResource.data,
    paretoRows,
    paretoFilter,
    marginResource,
    marginRows,
    marginFilter,
    rollupResource,
    rollupRows,
    scatterRows,
    warnings,
  };
}

export type ProductAnalytics = ReturnType<typeof useProductAnalytics>;
