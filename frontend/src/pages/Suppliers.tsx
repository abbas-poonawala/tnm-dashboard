import PageIntro from "../components/PageIntro";
import { useCallback, useState } from "react";
import StateMessage from "../components/StateMessage";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import SectionHeader from "../components/SectionHeader";
import PageTabs, { TabPanel } from "../components/PageTabs";
import { Button } from "../components/ui/button";
import { useApiResource } from "../hooks/useApiResource";
import { formatCount, formatCurrency } from "../lib/format";
import {
  getSuppliers,
  type Supplier,
  type SupplierArticleMapping,
  type SupplierIssue,
} from "../services/api";
import { RefreshCw } from "lucide-react";

const TABS = [
  { id: "directory", label: "Directory" },
  { id: "articles", label: "Articles" },
  { id: "issues", label: "Data issues" },
] as const;

type SupplierTab = (typeof TABS)[number]["id"];

export default function Suppliers() {
  const fetchSuppliers = useCallback(() => getSuppliers(), []);
  const resource = useApiResource("suppliers", fetchSuppliers);
  const result = resource.data;
  const [activeTab, setActiveTab] = useState<SupplierTab>("directory");

  const warnings = result
    ? [
        ...(result.summary.duplicate_mapping_groups > 0
          ? [`Duplicate article mapping groups: ${formatCount(result.summary.duplicate_mapping_groups)}.`]
          : []),
        ...(result.summary.issue_count > 0
          ? [`Supplier data issues reported: ${formatCount(result.summary.issue_count)}.`]
          : []),
      ]
    : [];

  const supplierColumns: TableColumn<Supplier>[] = [
    { key: "supplier_name", label: "Supplier" },
    { key: "contact_person", label: "Contact person" },
    { key: "whatsapp_number", label: "WhatsApp" },
    { key: "city", label: "City" },
    {
      key: "typical_lead_time_days",
      label: "Lead time (days)",
      align: "right",
      render: (value) => formatCount(value),
    },
    {
      key: "minimum_order_value",
      label: "Minimum order",
      align: "right",
      render: (value) => formatCurrency(value),
    },
    { key: "delivery_terms", label: "Delivery terms" },
    { key: "status", label: "Status" },
  ];

  const mappingColumns: TableColumn<SupplierArticleMapping>[] = [
    { key: "category", label: "Category" },
    { key: "sub_category", label: "Subcategory" },
    { key: "article_name", label: "Article" },
    { key: "shade_variants", label: "Shade / variants" },
    {
      key: "candidates",
      label: "Supplier candidates",
      render: (_value, row) =>
        row.candidates
          .map((candidate) =>
            `${candidate.supplier_name}${candidate.priority === null ? "" : ` (${candidate.priority})`}`
          )
          .join(", ") || "—",
    },
    { key: "selected_supplier", label: "Selected supplier" },
    {
      key: "duplicate",
      label: "Mapping status",
      render: (value) => value ? "Duplicate mapping" : "Unique",
    },
  ];

  const issueColumns: TableColumn<SupplierIssue>[] = [
    { key: "type", label: "Issue" },
    { key: "source_sheet", label: "Source" },
    {
      key: "source_row",
      label: "Row(s)",
      align: "right",
      render: (_value, row) =>
        row.source_rows?.join(", ") ||
        (row.source_row === null || row.source_row === undefined
          ? "—"
          : formatCount(row.source_row)),
    },
    {
      key: "message",
      label: "Details",
      render: (_value, row) =>
        row.message || (
          [
          row.field ? `Field: ${row.field}` : "",
          row.value ? `Value: ${row.value}` : "",
          row.supplier_names?.length
            ? `Tied suppliers: ${row.supplier_names.join(", ")}`
            : "",
          row.key?.article_name ? `Article: ${row.key.article_name}` : "",
          ].filter(Boolean).join(" · ") || row.type
        ),
    },
  ];

  return (
    <div className="overview-page">
      <PageIntro>
        <div>
          <p className="eyebrow">OPERATIONS / SUPPLIER DIRECTORY</p>
          <h2>Suppliers</h2>
          <p>
            Read-only supplier directory and existing article mappings.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void resource.refresh()}
          disabled={resource.loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          {resource.loading ? "Loading..." : "Refresh"}
        </Button>
      </PageIntro>

      <SectionHeader
        title="Supplier overview"
        description="Supplier information is loaded from the separate supplier workbook."
      />

      <PageTabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Supplier views"
        idPrefix="suppliers"
      />

      {resource.loading && (
        <StateMessage variant="loading">Loading suppliers...</StateMessage>
      )}
      {resource.error && (
        <StateMessage variant="error" title="Could not load supplier data.">
          {resource.error}
        </StateMessage>
      )}
      {result && (
        <>
          <DataQualityNotice warnings={warnings} />

          <TabPanel
            id="suppliers-panel-directory"
            labelledBy="suppliers-tab-directory"
            active={activeTab === "directory"}
          >
          <section className="overview-table-section">
            <SectionHeader title="Supplier directory" />
            <DataTable
              columns={supplierColumns}
              data={result.suppliers}
              rowKey={(row) => `${row.sheet_row}-${row.supplier_name}`}
              emptyMessage="No supplier records are available."
            />
          </section>
          </TabPanel>

          <TabPanel
            id="suppliers-panel-articles"
            labelledBy="suppliers-tab-articles"
            active={activeTab === "articles"}
          >
          <section className="overview-table-section">
            <SectionHeader title="Article mappings" />
            <DataTable
              columns={mappingColumns}
              data={result.article_mappings}
              rowKey={(row) => `${row.sheet_row}-${row.article_name}`}
              emptyMessage="No article supplier mappings are available."
            />
          </section>
          </TabPanel>

          <TabPanel
            id="suppliers-panel-issues"
            labelledBy="suppliers-tab-issues"
            active={activeTab === "issues"}
          >
            {result.issues.length > 0 ? (
              <section className="overview-table-section">
                <SectionHeader title="Supplier data-quality issues" />
                <DataTable
                  columns={issueColumns}
                  data={result.issues}
                  rowKey={(row) =>
                    `${row.source_sheet}-${row.source_row ?? row.source_rows?.join("-") ?? ""}-${row.type}`
                  }
                  emptyMessage="No supplier data-quality issues were reported."
                />
              </section>
            ) : (
              <StateMessage variant="empty">No supplier data issues were reported.</StateMessage>
            )}
          </TabPanel>
        </>
      )}
    </div>
  );
}
