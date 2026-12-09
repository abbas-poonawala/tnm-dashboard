import ServerPagination from "../components/ServerPagination";
import StateMessage from "../components/StateMessage";
import { useCallback, useState } from "react";
import DataQualityNotice from "../components/DataQualityNotice";
import DataTable, { type TableColumn } from "../components/DataTable";
import FilterBar from "../components/FilterBar";
import SectionHeader from "../components/SectionHeader";
import { Button } from "../components/ui/button";
import { useApiResource } from "../hooks/useApiResource";
import { formatCount } from "../lib/format";
import {
  getRestockingData,
  exportPath,
  type RestockingData,
} from "../services/api";
import { RefreshCw } from "lucide-react";

type RestockingRow = RestockingData["items"][number];

export default function Restocking() {
  const [categoryDraft, setCategoryDraft] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);

  const fetchRestocking = useCallback(
    () =>
      getRestockingData({
        category: category || undefined,
        search: search || undefined,
        limit: 100,
        offset,
      }),
    [category, search, offset]
  );
  const resource = useApiResource(
    `analytics-restocking:${category}:${search}:${offset}`,
    fetchRestocking
  );
  const result = resource.data;

  const columns: TableColumn<RestockingRow>[] = [
    { key: "category", label: "Category" },
    { key: "item", label: "Product" },
    { key: "shade", label: "Shade / Variant" },
    { key: "alerts", label: "Hooks alert" },
    {
      key: "hook_stock",
      label: "Hook stock",
      align: "right",
      render: (value) => formatCount(value),
    },
    {
      key: "upind",
      label: "UpIND",
      align: "right",
      render: (value) => formatCount(value),
    },
    {
      key: "uppack",
      label: "UpPACK",
      align: "right",
      render: (value) => formatCount(value),
    },
    {
      key: "hook_bhiwandi",
      label: "Bhiwandi",
      align: "right",
      render: (value) => formatCount(value),
    },
    {
      key: "supplier",
      label: "Selected supplier",
    },
  ];

  function applyFilters() {
    setCategory(categoryDraft.trim());
    setSearch(searchDraft.trim());
    setOffset(0);
  }

  return (
    <div className="overview-page">
      <div className="page-intro">
        <div>
          <p className="eyebrow">OPERATIONS / STOCK ALERTS</p>
          <h2>Restocking</h2>
          <p>
            Items with existing Hooks Alerts values, with stock and selected
            supplier details.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void resource.refresh()}
          disabled={resource.loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          {resource.loading ? "Loading..." : "Refresh"}
        </Button>
      </div>

      <SectionHeader
        title="Restocking candidates"
        description="No reorder quantity is inferred; review the existing Hooks alert and stock data."
        action={
          <FilterBar
            searchValue={searchDraft}
            onSearchChange={setSearchDraft}
            searchPlaceholder="Item or shade"
            filters={
              <label>
                <span>Category</span>
                <input
                  value={categoryDraft}
                  onChange={(event) => setCategoryDraft(event.target.value)}
                  placeholder="Category"
                />
              </label>
            }
            actions={
              <>
                <Button type="button" variant="outline" size="sm" onClick={applyFilters}>
                  Apply filters
                </Button>
                {(category || search) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCategory("");
                      setSearch("");
                      setCategoryDraft("");
                      setSearchDraft("");
                      setOffset(0);
                    }}
                  >
                    Clear
                  </Button>
                )}
              </>
            }
          />
        }
      />

      {resource.loading && (
        <StateMessage variant="loading">Loading restocking data...</StateMessage>
      )}
      {resource.error && (
        <StateMessage variant="error" title="Could not load restocking data.">
          {resource.error}
        </StateMessage>
      )}
      {result && (
        <>
          <DataQualityNotice warnings={result.data_quality_warnings} />
          <DataTable
            columns={columns}
            data={result.items}
            rowKey={(row) => `${row.category}-${row.item}-${row.shade}`}
            exportFileName="tnm-restocking.csv"
            exportPath={exportPath("restocking", { category, search })}
            emptyMessage="No items with Hooks alerts match these filters."
          />
          {result.total > 100 && (
            <ServerPagination
              offset={offset}
              pageSize={100}
              total={result.total}
              loading={resource.loading}
              onOffsetChange={setOffset}
            />
          )}
        </>
      )}
    </div>
  );
}
