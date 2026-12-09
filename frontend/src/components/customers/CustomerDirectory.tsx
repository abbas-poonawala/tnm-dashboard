import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import CustomerDetailPanel from "./CustomerDetailPanel";
import { createCustomerColumns } from "./customerColumns";
import DataQualityNotice from "../DataQualityNotice";
import DataTable from "../DataTable";
import FilterBar from "../FilterBar";
import MetricCard from "../MetricCard";
import ServerPagination from "../ServerPagination";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { Button } from "../ui/button";
import { useApiResource } from "../../hooks/useApiResource";
import { formatCount } from "../../lib/format";
import { exportPath, getCustomer, getCustomers } from "../../services/api";

const PAGE_SIZE = 100;
const SEARCH_DEBOUNCE_MS = 275;

export default function CustomerDirectory() {
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setOffset(0);
      setSearch(searchDraft.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timeout);
  }, [searchDraft]);

  const fetchCustomers = useCallback(
    () => getCustomers(search || undefined, PAGE_SIZE, offset),
    [search, offset]
  );
  const customersResource = useApiResource(
    `customers:${search}:${offset}`,
    fetchCustomers
  );
  const fetchDetail = useCallback(
    () => getCustomer(selectedCustomerId ?? ""),
    [selectedCustomerId]
  );
  const detailResource = useApiResource(
    `customer:${selectedCustomerId ?? "none"}`,
    fetchDetail,
    selectedCustomerId !== null
  );

  const result = customersResource.data;
  const searchPending = searchDraft.trim() !== search;
  const loadingResults = searchPending || customersResource.loading;
  const customers = loadingResults ? [] : result?.customers ?? [];
  const total = loadingResults ? 0 : result?.total ?? 0;
  const columns = useMemo(
    () => createCustomerColumns(setSelectedCustomerId),
    []
  );

  const warnings = result
    ? [
        ...(result.summary.duplicate_customer_ids > 0
          ? [`${formatCount(result.summary.duplicate_customer_ids)} duplicate Customer ID record(s). Purchase history cannot be uniquely associated for these IDs.`]
          : []),
        ...(result.summary.rows_missing_customer_id > 0
          ? [`${formatCount(result.summary.rows_missing_customer_id)} customer record(s) have no Customer ID.`]
          : []),
      ]
    : [];

  return (
    <>
      <SectionHeader
        title="Customer records"
        description="Profile fields are shown only on this dedicated page; customer details remain excluded from generic audit output."
        action={
          <div className="customer-directory-actions">
            <FilterBar
              searchValue={searchDraft}
              onSearchChange={setSearchDraft}
              searchPlaceholder="Name, customer ID or phone number"
              actions={
                searchDraft ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSearchDraft("")}
                  >
                    Clear
                  </Button>
                ) : undefined
              }
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void customersResource.refresh()}
              disabled={customersResource.loading}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {customersResource.loading ? "Loading..." : "Refresh"}
            </Button>
          </div>
        }
      />

      {loadingResults && (
        <StateMessage variant="loading">Searching customers...</StateMessage>
      )}
      {customersResource.error && (
        <StateMessage variant="error" title="Could not load customer records.">
          {customersResource.error}
        </StateMessage>
      )}
      {result && (
        <>
          <DataQualityNotice warnings={warnings} />
          <div className="metrics-grid">
            <MetricCard
              label="Unique customers with valid IDs"
              value={formatCount(result.summary.unique_customer_count)}
              detail="Duplicate and blank IDs excluded"
            />
            <MetricCard
              label="Matching records"
              value={formatCount(total)}
              detail="Name, ID or phone number"
            />
            <MetricCard
              label="Duplicate customer IDs"
              value={formatCount(result.summary.duplicate_customer_ids)}
              detail="History stays unlinked when ambiguous"
            />
            <MetricCard
              label="Missing customer IDs"
              value={formatCount(result.summary.rows_missing_customer_id)}
              detail="Profile records without an ID"
            />
          </div>

          <DataTable
            columns={columns}
            data={customers}
            rowKey={(row) => `${row.sheet_row}-${row.customer_id ?? "missing"}`}
            exportFileName="tnm-customers.csv"
            exportPath={exportPath("customers", { search })}
            emptyMessage={
              loadingResults
                ? "Searching customers..."
                : search
                  ? "No customer matches this search."
                  : "No customer records are available."
            }
          />
          {total > PAGE_SIZE && (
            <ServerPagination
              offset={offset}
              pageSize={PAGE_SIZE}
              total={total}
              loading={customersResource.loading}
              onOffsetChange={setOffset}
            />
          )}
        </>
      )}

      {selectedCustomerId && (
        <CustomerDetailPanel
          customerId={selectedCustomerId}
          resource={detailResource}
          onClose={() => setSelectedCustomerId(null)}
        />
      )}
    </>
  );
}
