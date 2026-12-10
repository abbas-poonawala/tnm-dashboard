import { useState } from "react";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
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
  const [draft, setDraft] = useState<OperationsSettings>(() => ({ ...settings }));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function updateNumber(key: keyof OperationsSettings, value: string) {
    setDraft((current) => ({ ...current, [key]: Number(value) }));
  }

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    try {
      await saveOperationsSettings(draft);
      await onSaved();
    } catch (saveFailure) {
      setSaveError(saveFailure instanceof Error ? saveFailure.message : "Could not save targets.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="targets-form" onSubmit={(event) => { event.preventDefault(); void handleSave(); }}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <label>
            <span>Collected revenue target (₹)</span>
            <input type="number" min="0" step="0.01" required
              value={draft.revenue_target}
              onChange={(event) => updateNumber("revenue_target", event.target.value)} />
          </label>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <label>
            <span>Recorded item profit target (₹)</span>
            <input type="number" min="0" step="0.01" required
              value={draft.profit_target}
              onChange={(event) => updateNumber("profit_target", event.target.value)} />
          </label>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <label>
            <span>Gross margin target (%)</span>
            <input type="number" min="-100" max="100" step="0.01" required
              value={draft.margin_target_percent}
              onChange={(event) => updateNumber("margin_target_percent", event.target.value)} />
          </label>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <label>
            <span>Stock cover threshold (days)</span>
            <input type="number" min="1" max="365" step="1" required
              value={draft.stock_cover_days}
              onChange={(event) => updateNumber("stock_cover_days", event.target.value)} />
          </label>
        </Grid>
      </Grid>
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
      <Stack
        className="operations-panel-heading"
        direction={{ xs: "column", md: "row" }}
        spacing={2.5}
        useFlexGap
        sx={{
          alignItems: { xs: "stretch", md: "flex-start" },
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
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
      </Stack>

      {loading && !data && <p className="data-message" role="status">Loading targets...</p>}
      {error && <p className="data-error" role="alert">{error}</p>}
      {saved && <p className="operations-success" role="status">Targets saved on the server.</p>}

      {data && !editing && (
        <Grid container spacing={1.75}>
          {data.targets.map((target) => {
            const visualProgress = target.progress_percent === null
              ? 0 : Math.min(100, Math.max(0, target.progress_percent));
            return (
              <Grid size={{ xs: 12, sm: 6, lg: 4 }} key={target.key}>
                <article className={`target-progress-card target-status-${target.status}`}>
                  <div className="target-progress-top">
                    <h4>{target.label}</h4>
                    <span className="target-status">{statusLabel(target.status)}</span>
                  </div>
                  <Typography
                    component="p"
                    sx={{
                      mt: 2.25,
                      mb: 0.375,
                      color: "text.primary",
                      fontFamily: "var(--font-display)",
                      fontSize: { xs: "1.75rem", sm: "1.9rem" },
                      lineHeight: 1.15,
                      fontVariantNumeric: "tabular-nums",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {targetValue(target.actual, target.unit)}
                  </Typography>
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
              </Grid>
            );
          })}
        </Grid>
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
