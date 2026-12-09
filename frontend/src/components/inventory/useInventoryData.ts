import { useCallback, useState } from "react";
import { useAnalyticsDateRange } from "../../context/AnalyticsDateRangeContext";
import { useApiResource } from "../../hooks/useApiResource";
import { analyticsQualityWarnings, mergeWarnings } from "../../lib/format";
import { loadSettings, saveSettings } from "../../lib/settings";
import {
  getDeadStock,
  getIncomingStock,
  getInventoryMetrics,
  getStockAgeing,
} from "../../services/api";

export function useInventoryData() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const fetchMetrics = useCallback(() => getInventoryMetrics(range), [range]);
  const fetchIncoming = useCallback(() => getIncomingStock(range), [range]);
  const fetchAgeing = useCallback(() => getStockAgeing(), []);
  const metrics = useApiResource(`inventory-metrics:${rangeKey}`, fetchMetrics);
  const incoming = useApiResource(`incoming-incoming:${rangeKey}`, fetchIncoming);
  const ageing = useApiResource("inventory-ageing", fetchAgeing);
  const [deadStockWindow, setDeadStockWindow] = useState(() => loadSettings().deadStockWindow);
  const fetchDeadStock = useCallback(() => getDeadStock({ window_days: deadStockWindow }), [deadStockWindow]);
  const deadStock = useApiResource(`inventory-dead-stock:${deadStockWindow}`, fetchDeadStock);

  const updateDeadStockWindow = (window: 60 | 90) => {
    setDeadStockWindow(window);
    saveSettings({ ...loadSettings(), deadStockWindow: window });
  };

  const incomingWarnings = incoming.data?.summary.unparseable_dates
    ? [`Incoming stock rows with unparseable dates: ${incoming.data.summary.unparseable_dates}.`]
    : [];
  const warnings = mergeWarnings(
    analyticsQualityWarnings(metrics.data?.data_quality),
    analyticsQualityWarnings(ageing.data?.data_quality),
    analyticsQualityWarnings(deadStock.data?.data_quality),
    incomingWarnings
  );

  return {
    range,
    metrics,
    incoming,
    ageing,
    deadStock,
    deadStockWindow,
    updateDeadStockWindow,
    warnings,
  };
}

export type InventoryData = ReturnType<typeof useInventoryData>;
