
import { Outlet } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import { CatalogueProvider } from "../context/CatalogueContext";
import { AnalyticsDateRangeProvider } from "../context/AnalyticsDateRangeContext";
import "./DashboardLayout.css";

export default function DashboardLayout() {
  return (
    <AnalyticsDateRangeProvider>
      <CatalogueProvider>
        <div className="dashboard-layout">
          <Sidebar />

          <div className="dashboard-main">
            <Topbar />
            <main className="dashboard-content">
              <Outlet />
            </main>
          </div>
        </div>
      </CatalogueProvider>
    </AnalyticsDateRangeProvider>
  );
}
