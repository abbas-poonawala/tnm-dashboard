import { useState } from "react";
import type { ApiResource } from "../../hooks/useApiResource";
import { formatCurrency } from "../../lib/format";
import {
  saveOperationsSettings,
  type OperationsSettings,
  type OperationsStatus,
} from "../../services/api";
import { Button } from "../ui/button";

type TargetsPanelProps = {
  resource: ApiResource<OperationsStatus>;
};

type TargetsFormProps = {
  settings: OperationsSettings;
  onSaved: () => Promise<void>;
  onCancel: () => void;
};

function targetValue(value: number | null, unit: "currency" | "percent"): string {
  if (value === null) return "Unavailable";
  return unit === "percent" ? `${value.toFixed(2)}%` : formatCurrency(value);
}

function statusLabel(status: string): string {
  return {
    on_track: "On track",
    at_risk: "Needs attention",
    no_target: "No target set",
    unavailable: "Unavailable",
  }[status] ?? status;
}

function TargetsForm({ settings, onSaved, onCancel }: TargetsFormProps) {
  const [draft, setDraft] = useState<OperationsSettings>(() => ({
    ...settings,
    daily_summary_recipients: [...settings.daily_summary_recipients],
  }));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function updateNumber(
    key: Exclude<keyof OperationsSettings, "daily_summary_recipients">,
    value: string,
  ) {
    setDraft((current) => ({ ...current, [key]: Number(value) }));
  }

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    try {
      await saveOperationsSettings({
        ...draft,
        daily_summary_recipients: draft.daily_summary_recipients
          .flatMap((address) => address.split(","))
          .map((address) => address.trim())
          .filter(Boolean),
      });
      await onSaved();
    } catch (saveFailure) {
      setSaveError(saveFailure instanceof Error ? saveFailure.message : "Could not save targets.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="targets-form" onSubmit={(event) => { event.preventDefault(); void handleSave(); }}>
      <div className="targets-form-grid">
        <label>
          <span>Collected revenue target (₹)</span>
          <input type="number" min="0" step="0.01" required
            value={draft.revenue_target}
            onChange={(event) => updateNumber("revenue_target", event.target.value)} />
        </label>
        <label>
          <span>Recorded item profit target (₹)</span>
          <input type="number" min="0" step="0.01" required
            value={draft.profit_target}
            onChange={(event) => updateNumber("profit_target", event.target.value)} />
        </label>
        <label>
          <span>Gross margin target (%)</span>
          <input type="number" min="-100" max="100" step="0.01" required
            value={draft.margin_target_percent}
            onChange={(event) => updateNumber("margin_target_percent", event.target.value)} />
        </label>
        <label>
          <span>Stock cover threshold (days)</span>
          <input type="number" min="1" max="365" step="1" required
            value={draft.stock_cover_days}
            onChange={(event) => updateNumber("stock_cover_days", event.target.value)} />
        </label>
        <label>
          <span>Daily summary lookback (days)</span>
          <input type="number" min="1" max="365" step="1" required
            value={draft.alert_window_days}
            onChange={(event) => updateNumber("alert_window_days", event.target.value)} />
        </label>
        <label>
          <span>Daily summary recipients (comma-separated)</span>
          <input type="text"
            value={draft.daily_summary_recipients.join(", ")}
            onChange={(event) => setDraft((current) => ({
              ...current, daily_summary_recipients: [event.target.value],
            }))} />
        </label>
      </div>
      <p className="data-message">
        The daily email uses this lookback ending on the latest loaded sale date. SMTP must be configured on the server.
      </p>
      {saveError && <p className="data-error" role="alert">{saveError}</p>}
      <div className="operations-actions">
        <Button type="submit" size="sm" disabled={saving}>{saving ? "Saving..." : "Save targets"}</Button>
        <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export default function TargetsPanel({ resource }: TargetsPanelProps) {
  const { data, loading, error, refresh } = resource;
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const editable = data?.settings_storage?.editable === true;

  async function handleSaved() {
    await refresh();
    setEditing(false);
    setSaved(true);
  }

  return (
    <section className="operations-panel" aria-labelledby="targets-heading">
      <div className="operations-panel-heading">
        <div>
          <p className="eyebrow">TARGETS / SELECTED PERIOD</p>
          <h3 id="targets-heading">Performance targets</h3>
          <p>Progress uses the same collected revenue and recorded item profit shown above.</p>
        </div>
        {data && editable && !editing && (
          <Button type="button" variant="outline" size="sm" onClick={() => { setEditing(true); setSaved(false); }}>
            Edit targets
          </Button>
        )}
      </div>

      {loading && !data && <p className="data-message" role="status">Loading targets...</p>}
      {error && <p className="data-error" role="alert">{error}</p>}
      {saved && <p className="operations-success" role="status">Targets saved on the server.</p>}

      {data && !editing && (
        <div className="target-progress-grid">
          {data.targets.map((target) => {
            const visualProgress = target.progress_percent === null
              ? 0 : Math.min(100, Math.max(0, target.progress_percent));
            return (
              <article className={`target-progress-card target-status-${target.status}`} key={target.key}>
                <div className="target-progress-top">
                  <h4>{target.label}</h4>
                  <span className="target-status">{statusLabel(target.status)}</span>
                </div>
                <p className="target-actual">{targetValue(target.actual, target.unit)}</p>
                <p className="target-goal">Target {targetValue(target.target, target.unit)}</p>
                <div
                  className="target-progress-track"
                  role="progressbar"
                  aria-label={`${target.label} progress`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(visualProgress)}
                >
                  <span style={{ width: `${visualProgress}%` }} />
                </div>
                <p className="target-progress-caption">
                  {target.progress_percent === null
                    ? "Set a non-zero target to measure progress."
                    : `${target.progress_percent.toFixed(1)}% of target`}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {data && !editable && (
        <p className="data-message">
          Server settings are managed by <code>TNM_SETTINGS_JSON</code> on this deployment.
          Update the environment variable and redeploy to change targets or summary recipients.
        </p>
      )}

      {editing && data && (
        <TargetsForm
          key={JSON.stringify(data.settings)}
          settings={data.settings}
          onSaved={handleSaved}
          onCancel={() => setEditing(false)}
        />
      )}
    </section>
  );
}
