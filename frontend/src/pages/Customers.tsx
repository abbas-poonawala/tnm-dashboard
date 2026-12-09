import { useState, type KeyboardEvent } from "react";
import CustomerCohorts from "../components/customers/CustomerCohorts";
import CustomerConcentration from "../components/customers/CustomerConcentration";
import CustomerDirectory from "../components/customers/CustomerDirectory";
import CustomerLapsed from "../components/customers/CustomerLapsed";
import CustomerSegments from "../components/customers/CustomerSegments";

const TABS = [
  { id: "directory", label: "Directory" },
  { id: "segments", label: "Segments" },
  { id: "cohorts", label: "Cohorts" },
  { id: "lapsed", label: "Lapsed" },
  { id: "concentration", label: "Concentration" },
] as const;

type CustomerTab = (typeof TABS)[number]["id"];

export default function Customers() {
  const [activeTab, setActiveTab] = useState<CustomerTab>("directory");

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TABS.length - 1;
    else return;
    event.preventDefault();
    const nextTab = TABS[nextIndex];
    setActiveTab(nextTab.id);
    document.getElementById(`customer-tab-${nextTab.id}`)?.focus();
  }

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">CUSTOMER DIRECTORY / PURCHASE BEHAVIOUR</p>
          <h2>Customers</h2>
          <p>
            Profiles, matched bill history, retention, and revenue concentration
            from the cached sales dataset.
          </p>
        </div>
      </div>

      <div className="customer-tabs" role="tablist" aria-label="Customer analytics views">
        {TABS.map((tab, index) => (
          <button
            key={tab.id}
            id={`customer-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`customer-panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            className={activeTab === tab.id ? "is-active" : undefined}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(event) => handleTabKey(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {TABS.map((tab) => (
        <div
          key={tab.id}
          id={`customer-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`customer-tab-${tab.id}`}
          hidden={activeTab !== tab.id}
        >
          {activeTab === tab.id && tab.id === "directory" && <CustomerDirectory />}
          {activeTab === tab.id && tab.id === "segments" && <CustomerSegments />}
          {activeTab === tab.id && tab.id === "cohorts" && <CustomerCohorts />}
          {activeTab === tab.id && tab.id === "lapsed" && <CustomerLapsed />}
          {activeTab === tab.id && tab.id === "concentration" && <CustomerConcentration />}
        </div>
      ))}
    </div>
  );
}
