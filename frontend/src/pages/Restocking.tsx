import PageIntro from "../components/PageIntro";
import MetricGrid from "../components/MetricGrid";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import DataQualityNotice from "../components/DataQualityNotice";
import FilterBar from "../components/FilterBar";
import MetricCard from "../components/MetricCard";
import PageTabs, { TabPanel } from "../components/PageTabs";
import StateMessage from "../components/StateMessage";
import { Button } from "../components/ui/button";
import LowStock from "../components/restocking/LowStock";
import SmartRestock, { type RestockDrafts } from "../components/restocking/SmartRestock";
import RestockLogPanel from "../components/restocking/RestockLogPanel";
import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import { useApiResource } from "../hooks/useApiResource";
import { analyticsQualityWarnings, formatCount, formatCurrency, mergeWarnings } from "../lib/format";
import {
  getRestockAnalysis,
  saveRestockLog,
  type RestockAnalysisRow,
  type RestockLogSaveResponse,
} from "../services/api";

const TABS = [
  { id: "low-stock", label: "Low stock" },
  { id: "smart", label: "Smart restock list" },
  { id: "log", label: "Restock log" },
] as const;

type RestockingTab = (typeof TABS)[number]["id"];
type PlanningSettings = {
  threshold: number;
  leadTime: number;
  cover: number;
  safety: number;
  deadStock: number;
};

const DEFAULT_SETTINGS: PlanningSettings = {
  threshold: 2,
  leadTime: 7,
  cover: 14,
  safety: 3,
  deadStock: 90,
};

function makeDrafts(rows: RestockAnalysisRow[]): RestockDrafts {
  return Object.fromEntries(rows.map((row) => [row.key, {
    selected: row.recommendation !== "review",
    quantity: row.suggested_quantity,
    source: row.suggested_source === "none" ? "loft" : row.suggested_source,
    note: "",
  }]));
}

export default function Restocking() {
  const { range, key: rangeKey } = useAnalyticsDateRange();
  const [activeTab, setActiveTab] = useState<RestockingTab>("low-stock");
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [settings, setSettings] = useState<PlanningSettings>(DEFAULT_SETTINGS);
  const [drafts, setDrafts] = useState<RestockDrafts>({});
  const [saveState, setSaveState] = useState<{
    loading: boolean;
    error: string | null;
    result: RestockLogSaveResponse | null;
  }>({ loading: false, error: null, result: null });
  const draftsKey = useRef("");

  const fetchRestocking = useCallback(
    () => getRestockAnalysis({
      ...range,
      search: search || undefined,
      category: category || undefined,
      threshold: settings.threshold,
      lead_time_days: settings.leadTime,
      cover_days: settings.cover,
      safety_days: settings.safety,
      dead_stock_days: settings.deadStock,
    }),
    [range, search, category, settings],
  );
  const resource = useApiResource(
    `restocking-analysis:${rangeKey}:${search}:${category}:${JSON.stringify(settings)}`,
    fetchRestocking,
  );
  const result = resource.data;

  useEffect(() => {
    if (!result) return;
    const nextKey = [
      result.as_of, rangeKey, search, category, JSON.stringify(settings),
    ].join("|");
    if (draftsKey.current === nextKey) return;
    draftsKey.current = nextKey;
    setDrafts(makeDrafts(result.recommendations));
  }, [result, rangeKey, search, category, settings]);

  const rows = useMemo(() => result?.recommendations ?? [], [result]);
  const selectedRows = rows.filter((row) => drafts[row.key]?.selected);
  const selectedCount = selectedRows.length;
  const canSave = selectedRows.length > 0 && selectedRows.every((row) => (
    ["Loft", "Bhiwandi", "Supplier"].includes(drafts[row.key]?.source)
  ));
  const warnings = mergeWarnings(
    result?.data_quality_warnings ?? [],
    analyticsQualityWarnings(result?.data_quality),
  );

  function updateSetting(key: keyof PlanningSettings, value: number) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  function addToSmartList(row: RestockAnalysisRow) {
    setDrafts((current) => current[row.key] ? current : {
      ...current,
      [row.key]: {
        selected: true,
        quantity: row.suggested_quantity || Math.max(settings.threshold, row.packet_size ?? 1),
        source: row.suggested_source === "none" ? "loft" : row.suggested_source,
        note: "",
      },
    });
    setActiveTab("smart");
  }

  function updateDraft(key: string, patch: Partial<(typeof drafts)[string]>) {
    setDrafts((current) => ({
      ...current,
      [key]: { ...current[key], ...patch },
    }));
  }

  function resetDrafts() {
    setDrafts(makeDrafts(rows));
  }

  function saveSelected() {
    const selected = rows.filter((row) => drafts[row.key]?.selected);
    if (selected.length === 0 || saveState.loading) return;
    if (selected.length > 500) {
      setSaveState({
        loading: false,
        error: "Save at most 500 items at a time.",
        result: null,
      });
      return;
    }
    if (!canSave) {
      setSaveState({
        loading: false,
        error: "Choose Loft, Bhiwandi, or Supplier for every selected item before saving.",
        result: null,
      });
      return;
    }
    setSaveState({ loading: true, error: null, result: null });
    void saveRestockLog(selected.map((row) => {
      const draft = drafts[row.key];
      return {
        item: row.item,
        shade: row.shade,
        barcode: row.barcode ?? "",
        restock_from: draft.source,
        date: result?.as_of ?? new Date().toISOString().slice(0, 10),
        notes: draft.note || row.recommendation_reason,
        current_quantity: row.total_stock_units ?? 0,
        restocked: false,
      };
    }))
      .then((response) => {
        setSaveState({ loading: false, error: null, result: response });
        if (response.status === "saved") {
          setDrafts((current) => Object.fromEntries(
            Object.entries(current).map(([key, draft]) => [key, { ...draft, selected: false }]),
          ));
          setActiveTab("log");
        }
      })
      .catch((error: unknown) => {
        setSaveState({
          loading: false,
          error: error instanceof Error ? error.message : "Could not save the Restock Log.",
          result: null,
        });
      });
  }

  return (
    <div className="overview-page">
      <PageIntro>
        <div>
          <p className="eyebrow">OPERATIONS / RESTOCK PLANNING</p>
          <h2>Restocking</h2>
          <p>
            Find low stock, then build a practical restock list using sales speed,
            stock age, and existing backup stock.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void resource.refresh()}
          disabled={resource.loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          {resource.loading ? "Loading..." : "Refresh"}
        </Button>
      </PageIntro>

      <FilterBar
        searchValue={searchDraft}
        onSearchChange={setSearchDraft}
        searchPlaceholder="Item, shade or barcode"
        filters={(
          <>
            <label>
              <span>Category</span>
              <input
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                placeholder="All categories"
              />
            </label>
            <label>
              <span>Low below</span>
              <input
                type="number"
                min={1}
                max={1000}
                value={settings.threshold}
                onChange={(event) => updateSetting("threshold", Math.max(1, Number(event.target.value) || 1))}
              />
            </label>
            <label>
              <span>Supplier lead days</span>
              <input
                type="number"
                min={0}
                max={365}
                value={settings.leadTime}
                onChange={(event) => updateSetting("leadTime", Math.max(0, Number(event.target.value) || 0))}
              />
            </label>
            <label>
              <span>Cover days</span>
              <input
                type="number"
                min={1}
                max={365}
                value={settings.cover}
                onChange={(event) => updateSetting("cover", Math.max(1, Number(event.target.value) || 1))}
              />
            </label>
            <label>
              <span>Safety days</span>
              <input
                type="number"
                min={0}
                max={365}
                value={settings.safety}
                onChange={(event) => updateSetting("safety", Math.max(0, Number(event.target.value) || 0))}
              />
            </label>
            <label>
              <span>Dead stock after</span>
              <input
                type="number"
                min={1}
                max={3650}
                value={settings.deadStock}
                onChange={(event) => updateSetting("deadStock", Math.max(1, Number(event.target.value) || 1))}
              />
            </label>
          </>
        )}
        actions={(
          <Button type="button" variant="outline" size="sm" onClick={() => setSearch(searchDraft.trim())}>
            Apply search
          </Button>
        )}
      />
      {(search || category) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setSearch(""); setSearchDraft(""); setCategory("");
          }}
        >
          Clear filters
        </Button>
      )}

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Restocking views"
        idPrefix="restocking"
      />

      {resource.loading && <StateMessage variant="loading">Checking stock and sales...</StateMessage>}
      {resource.error && (
        <StateMessage variant="error" title="Could not load restocking suggestions.">
          {resource.error}
        </StateMessage>
      )}
      {result && (
        <>
          <DataQualityNotice warnings={warnings} />
          <MetricGrid>
            <MetricCard
              label="Low on hooks"
              value={formatCount(result.summary.hook_low)}
              detail={`Below ${result.settings.threshold} units on display`}
            />
            <MetricCard
              label="Also low in loft"
              value={formatCount(result.summary.loft_low)}
              detail="Backup stock below the minimum"
            />
            <MetricCard
              label="Also low in Bhiwandi"
              value={formatCount(result.summary.bhiwandi_low)}
              detail="Godown stock below the minimum"
            />
            <MetricCard
              label="Low everywhere"
              value={formatCount(result.summary.all_low)}
              detail={`${formatCount(result.summary.unknown_stock)} need packet-size data checked`}
            />
            <MetricCard
              label="Ready to restock"
              value={formatCount(result.summary.restock_now)}
              detail={`${formatCount(result.summary.suggested_units)} units suggested`}
            />
            <MetricCard
              label="In your list"
              value={formatCount(selectedCount)}
              detail={`${formatCurrency(result.summary.estimated_cost)} estimated purchase cost`}
            />
          </MetricGrid>
          <p className="restock-method-note">
            Quantities use {result.settings.lead_time_days} supplier days + {result.settings.cover_days} cover days
            {" + "}{result.settings.safety_days} safety days. Items with no sale for {result.settings.dead_stock_days} days
            {" "}are flagged for review instead of automatic ordering.
          </p>

          <TabPanel
            id="restocking-panel-low-stock"
            labelledBy="restocking-tab-low-stock"
            active={activeTab === "low-stock"}
          >
            <LowStock result={result} selected={new Set(Object.keys(drafts))} onAdd={addToSmartList} />
          </TabPanel>
          <TabPanel
            id="restocking-panel-smart"
            labelledBy="restocking-tab-smart"
            active={activeTab === "smart"}
          >
            {saveState.result?.status === "duplicates" && (
              <div className="data-warning" role="alert">
                <strong>Duplicates found. Nothing was saved.</strong>
                <ul>
                  {saveState.result.duplicates.map((duplicate, index) => (
                    <li key={`${duplicate.item}-${duplicate.shade}-${index}`}>
                      {duplicate.item} / {duplicate.shade || "No shade"}: {duplicate.reason}
                      {duplicate.matches.some((match) => match.row_number !== null)
                        ? ` (log ${duplicate.matches.filter((match) => match.row_number !== null).map((match) => `row ${match.row_number}`).join(", ")})`
                        : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {saveState.error && (
              <div className="data-warning" role="alert">{saveState.error}</div>
            )}
            <SmartRestock
              resultRows={rows}
              drafts={drafts}
              onChange={updateDraft}
              onRemove={(key) => setDrafts((current) => {
                const next = { ...current };
                delete next[key];
                return next;
              })}
              onReset={resetDrafts}
              onSave={() => void saveSelected()}
              saving={saveState.loading}
              canSave={canSave}
            />
          </TabPanel>
          <TabPanel
            id="restocking-panel-log"
            labelledBy="restocking-tab-log"
            active={activeTab === "log"}
          >
            <RestockLogPanel refreshKey={saveState.result?.status === "saved" ? saveState.result.saved_count : 0} />
          </TabPanel>
        </>
      )}
    </div>
  );
}
