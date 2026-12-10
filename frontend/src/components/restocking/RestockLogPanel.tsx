import MetricGrid from "../MetricGrid";
import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import Box from "@mui/material/Box";
import DataQualityNotice from "../DataQualityNotice";
import DataTable, { type TableColumn } from "../DataTable";
import MetricCard from "../MetricCard";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import { Button } from "../ui/button";
import { useApiResource } from "../../hooks/useApiResource";
import { downloadCsv } from "../../lib/csv";
import { formatCount } from "../../lib/format";
import { getRestockLog, type RestockLogRecord } from "../../services/api";

const columns: TableColumn<RestockLogRecord>[] = [
  {
    key: "item",
    label: "Item",
    render: (_value, row) => (
      <span className="table-stack">
        {row.item}
        <span className="table-secondary-text">
          {row.shade || "No shade"}{row.duplicate ? " · Duplicate" : ""}
        </span>
      </span>
    ),
  },
  { key: "barcode", label: "Barcode ID" },
  { key: "restock_from", label: "Restock from" },
  { key: "date", label: "Date" },
  { key: "time", label: "Time" },
  { key: "notes", label: "Notes" },
  {
    key: "current_quantity",
    label: "Current quantity",
    align: "right",
    render: (value) => formatCount(value as number | string | null),
  },
  {
    key: "restocked",
    label: "Restocked?",
    render: (_value, row) => (
      <span className={`restock-badge${row.restocked ? " restock-badge--move_stock" : " restock-badge--small_refill"}`}>
        {row.restocked_raw || (row.restocked ? "Yes" : "No")}
      </span>
    ),
  },
  {
    key: "row_number",
    label: "Sheet row",
    align: "right",
    render: (value) => formatCount(value as number),
  },
];

const exportColumns = [
  { key: "item", label: "Item" },
  { key: "shade", label: "Shade / Variant" },
  { key: "barcode", label: "Barcode ID" },
  { key: "restock_from", label: "Restock from" },
  { key: "date", label: "Date" },
  { key: "time", label: "Time" },
  { key: "notes", label: "Notes" },
  { key: "current_quantity", label: "Current Quantity [Overall]" },
  { key: "restocked_raw", label: "Restocked?" },
  { key: "duplicate", label: "Duplicate" },
];

export default function RestockLogPanel({ refreshKey }: { refreshKey: number }) {
  const fetchLog = useCallback(() => getRestockLog(), []);
  const resource = useApiResource("restock-log", fetchLog);
  const result = resource.data;
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);

  const refresh = resource.refresh;
  useEffect(() => {
    if (refreshKey > 0) void refresh();
  }, [refreshKey, refresh]);

  const records = onlyDuplicates
    ? result?.records.filter((record) => record.duplicate) ?? []
    : result?.records ?? [];

  return (
    <section>
      <SectionHeader
        title="Restock log"
        description="Entries saved to the Hooks workbook. Duplicate rows are flagged here; saving never changes stock quantities."
        action={(
          <div className="restock-smart-actions">
            <Button
              type="button"
              variant={onlyDuplicates ? "default" : "outline"}
              size="sm"
              onClick={() => setOnlyDuplicates((current) => !current)}
            >
              {onlyDuplicates ? "Show all" : "Show duplicates"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void resource.refresh()}
              disabled={resource.loading}
            >
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!result?.records.length}
              onClick={() => result && downloadCsv("tnm-restock-log.csv", exportColumns, result.records)}
            >
              <Download size={14} aria-hidden="true" /> Export CSV
            </Button>
          </div>
        )}
      />
      {resource.loading && <StateMessage variant="loading">Reading the Restock Log...</StateMessage>}
      {resource.error && (
        <StateMessage variant="error" title="Could not read the Restock Log.">
          {resource.error}
        </StateMessage>
      )}
      {result && (
        <>
          <DataQualityNotice warnings={result.warnings} />
          {!result.write_enabled && (
            <Box className="data-warning" sx={{ overflowWrap: "anywhere" }}>
              Restock Log writing is disabled on the server. Reading still works, but saving requires
              TNM_ENABLE_RESTOCK_LOG_WRITE=true and Sheets edit access.
            </Box>
          )}
          <MetricGrid>
            <MetricCard label="Log entries" value={formatCount(result.total)} detail={result.sheet_name} />
            <MetricCard label="Waiting to be restocked" value={formatCount(result.summary.pending)} detail="Restocked? is No or blank" />
            <MetricCard label="Restocked" value={formatCount(result.summary.restocked)} detail="Restocked? is Yes" />
            <MetricCard label="Duplicate rows" value={formatCount(result.summary.duplicates)} detail="Same item and shade, or item and barcode" />
          </MetricGrid>
          <DataTable
            columns={columns}
            data={records}
            rowKey={(row) => `${row.row_number}-${row.key ?? "invalid"}`}
            initialPageSize={25}
            emptyMessage={onlyDuplicates ? "No duplicate rows were found." : "The Restock Log is empty."}
          />
        </>
      )}
    </section>
  );
}
