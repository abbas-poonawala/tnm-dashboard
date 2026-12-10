import PageIntro from "../components/PageIntro";
import { useState } from "react";
import CustomerCohorts from "../components/customers/CustomerCohorts";
import CustomerConcentration from "../components/customers/CustomerConcentration";
import CustomerDirectory from "../components/customers/CustomerDirectory";
import CustomerLapsed from "../components/customers/CustomerLapsed";
import CustomerSegments from "../components/customers/CustomerSegments";
import PageTabs, { TabPanel } from "../components/PageTabs";

const TABS = [
  { id: "directory", label: "Customer list" },
  { id: "segments", label: "Groups" },
  { id: "cohorts", label: "Return visits" },
  { id: "lapsed", label: "Inactive" },
  { id: "concentration", label: "Top customers" },
] as const;

type CustomerTab = (typeof TABS)[number]["id"];

export default function Customers() {
  const [activeTab, setActiveTab] = useState<CustomerTab>("directory");

  return (
    <div className="overview-page">
      <PageIntro>
        <div>
          <p className="eyebrow">CUSTOMER DIRECTORY / PURCHASE BEHAVIOUR</p>
          <h2>Customers</h2>
          <p>
            Browse customer records, purchase history, buying groups, return visits,
            and top spenders.
          </p>
        </div>
      </PageIntro>

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Customer views"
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
