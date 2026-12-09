import { useState } from "react";
import CustomerCohorts from "../components/customers/CustomerCohorts";
import CustomerConcentration from "../components/customers/CustomerConcentration";
import CustomerDirectory from "../components/customers/CustomerDirectory";
import CustomerLapsed from "../components/customers/CustomerLapsed";
import CustomerSegments from "../components/customers/CustomerSegments";
import PageTabs, { TabPanel } from "../components/PageTabs";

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

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Customer analytics views"
        idPrefix="customer"
      />

      <TabPanel
        id="customer-panel-directory"
        labelledBy="customer-tab-directory"
        active={activeTab === "directory"}
      >
        <CustomerDirectory />
      </TabPanel>
      <TabPanel
        id="customer-panel-segments"
        labelledBy="customer-tab-segments"
        active={activeTab === "segments"}
      >
        <CustomerSegments />
      </TabPanel>
      <TabPanel
        id="customer-panel-cohorts"
        labelledBy="customer-tab-cohorts"
        active={activeTab === "cohorts"}
      >
        <CustomerCohorts />
      </TabPanel>
      <TabPanel
        id="customer-panel-lapsed"
        labelledBy="customer-tab-lapsed"
        active={activeTab === "lapsed"}
      >
        <CustomerLapsed />
      </TabPanel>
      <TabPanel
        id="customer-panel-concentration"
        labelledBy="customer-tab-concentration"
        active={activeTab === "concentration"}
      >
        <CustomerConcentration />
      </TabPanel>
    </div>
  );
}
