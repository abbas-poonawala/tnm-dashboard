
import { useLocation } from "react-router-dom";
import "./Topbar.css";

const pageNames: Record<string, string> = {
  "/": "Overview",
  "/categories": "Category Analytics",
  "/products": "Product Analytics",
  "/inventory": "Inventory",
  "/restocking": "Restocking",
  "/suppliers": "Suppliers",
  "/customers": "Customers",
  "/profitability": "Profitability",
};

export default function Topbar() {
  const location = useLocation();
  const title = pageNames[location.pathname] ?? "TNM Dashboard";

  return (
    <header className="topbar">
      <div className="topbar-heading">
        <p className="topbar-breadcrumb">THREADS & MORE / WORKSPACE</p>
        <h1>{title}</h1>
      </div>

      <div className="topbar-actions">
        <div className="sync-status">
          <span className="sync-dot" />
          <span>API connected</span>
        </div>

        <div className="topbar-date">
          <span className="date-icon">◷</span>
          <span>Last 30 days</span>
          <span className="date-chevron">⌄</span>
        </div>
      </div>
    </header>
  );
}
