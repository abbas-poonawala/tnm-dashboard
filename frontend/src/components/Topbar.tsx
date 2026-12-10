
import { useLocation } from "react-router-dom";
import { CalendarDays, LogOut } from "lucide-react";

import { useAnalyticsDateRange } from "../context/AnalyticsDateRangeContext";
import {
  generalDatePresets,
  monthDatePresets,
} from "../lib/datePresets";
import { useAuth } from "../context/AuthContext";
import { getBackendHealth } from "../services/api";
import { useApiResource } from "../hooks/useApiResource";
import { Button } from "./ui/button";
import ThemeToggle from "./ThemeToggle";

const pageNames: Record<string, string> = {
  "/": "Overview",
  "/transactions": "Transactions",
  "/categories": "Category analytics",
  "/products": "Product analytics",
  "/colour-of-the-week": "Colour of the Week",
  "/inventory": "Inventory",
  "/restocking": "Restocking",
  "/suppliers": "Suppliers",
  "/customers": "Customers",
  "/profitability": "Profitability",
  "/basket": "Basket & cross-sell",
  "/trends": "Trends",
  "/day": "Day view",
};

export default function Topbar() {
  const location = useLocation();
  const title = pageNames[location.pathname] ?? "TNM Dashboard";

  const { preset, setPreset } = useAnalyticsDateRange();
  const { logout } = useAuth();

  const health = useApiResource("backend-health", getBackendHealth);

  const connectionLabel = health.loading
    ? "Checking API..."
    : health.error
      ? "API unavailable"
      : "API connected";

  const connectionState = health.loading
    ? "is-pending"
    : health.error
      ? "is-error"
      : "is-connected";

  return (
    <header className="topbar">
      <div className="topbar-heading">
        <p className="topbar-breadcrumb">THREADS & MORE / WORKSPACE</p>
        <h1>{title}</h1>
      </div>

      <div className="topbar-actions">
        <ThemeToggle />

        <div
          className={`sync-status ${connectionState}`}
          role="status"
          aria-live="polite"
          title={health.error ?? undefined}
        >
          <span className="sync-dot" />
          <span>{connectionLabel}</span>
        </div>

        <label className="topbar-date">
          <CalendarDays
            className="date-icon"
            size={15}
            aria-hidden="true"
          />
          <select
            value={preset}
            onChange={(event) =>
              setPreset(event.target.value as typeof preset)
            }
            aria-label="Analytics date range"
          >
            {generalDatePresets.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
            <optgroup label="Month based">
              {monthDatePresets.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        <Button
          className="topbar-logout"
          type="button"
          variant="outline"
          size="sm"
          onClick={logout}
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut size={15} aria-hidden="true" />
          <span>Sign out</span>
        </Button>
      </div>
    </header>
  );
}
