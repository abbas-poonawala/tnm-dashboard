
import { useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import { Button } from "./ui/button";
import CsvExportButton from "./CsvExportButton";

export type TableRowActions = {
  isExpanded: boolean;
  toggleExpanded: () => void;
};

export type TableColumn<T> = {
  key: keyof T;
  label: string;
  render?: (value: T[keyof T], row: T, actions: TableRowActions) => ReactNode;
  align?: "left" | "center" | "right";
  sortable?: boolean;
};

type DataTableProps<T> = {
  columns: TableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string | number;
  emptyMessage?: string;
  pagination?: boolean;
  initialPageSize?: number;
  initialSorting?: SortingState;
  getSubRows?: (row: T) => T[] | undefined;
  rowClassName?: (row: T) => string;
  exportFileName?: string;
  exportPath?: string;
  exportDisabled?: boolean;
};

export default function DataTable<T>({
  columns,
  data,
  rowKey,
  emptyMessage = "No records found",
  pagination = true,
  initialPageSize = 25,
  initialSorting = [],
  getSubRows,
  rowClassName,
  exportFileName = "tnm-table-export",
  exportPath,
  exportDisabled = false,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);

  const tableColumns = useMemo<ColumnDef<T, T[keyof T]>[]>(
    () =>
      columns.map((column) => ({
        id: String(column.key),
        accessorFn: (row) => row[column.key],
        enableSorting: column.sortable !== false,
        header: ({ column: tableColumn }) => {
          const sorted = tableColumn.getIsSorted();
          const SortIcon =
            sorted === "asc"
              ? ArrowUp
              : sorted === "desc"
                ? ArrowDown
                : ArrowUpDown;

          return (
            <div className={`data-table-heading align-${column.align ?? "left"}`}>
              {tableColumn.getCanSort() ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="data-table-sort-button"
                  onClick={tableColumn.getToggleSortingHandler()}
                  aria-label={`Sort by ${column.label}`}
                >
                  {column.label}
                  <SortIcon
                    className={[
                      "data-table-sort-icon",
                      sorted === "desc" ? "is-desc" : "",
                      sorted ? "" : "data-table-sort-idle",
                    ].filter(Boolean).join(" ")}
                    size={14}
                    aria-hidden="true"
                  />
                </Button>
              ) : (
                column.label
              )}
            </div>
          );
        },
        cell: ({ row }) => {
          const value = row.original[column.key];
          return column.render
            ? column.render(value, row.original, {
                isExpanded: row.getIsExpanded(),
                toggleExpanded: () => row.toggleExpanded(),
              })
            : String(value ?? "—");
        },
      })),
    [columns]
  );

  const table = useReactTable({
    data,
    columns: tableColumns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSubRows,
    initialState: {
      pagination: { pageSize: initialPageSize },
      sorting: initialSorting,
    },
  });

  const pageRows = table.getRowModel().rows;
  const pageCount = Math.max(table.getPageCount(), 1);

  return (
    <Box className="data-table-wrapper" sx={{ minWidth: 0, maxWidth: "100%" }}>
      <div className="data-table-toolbar">
        <span>{exportPath ? "Full filtered export" : `${data.length.toLocaleString("en-IN")} loaded rows`}</span>
        <CsvExportButton
          filename={exportFileName}
          columns={columns}
          rows={data}
          exportPath={exportPath}
          disabled={exportDisabled}
        />
      </div>
      <Box className="data-table-scroll" sx={{ width: "100%", maxWidth: "100%", overflowX: "auto" }}>
        <table className="data-table">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    aria-sort={
                      header.column.getIsSorted() === "asc"
                        ? "ascending"
                        : header.column.getIsSorted() === "desc"
                          ? "descending"
                          : "none"
                    }
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>

          <tbody>
            {pageRows.length > 0 ? (
              pageRows.map((row) => (
                <tr
                  key={rowKey(row.original)}
                  className={rowClassName?.(row.original)}
                >
                  {row.getVisibleCells().map((cell) => {
                    const column = columns.find(
                      (candidate) => String(candidate.key) === cell.column.id
                    );

                    return (
                      <td
                        key={cell.id}
                        className={`align-${column?.align ?? "left"}`}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  className="data-table-empty"
                  colSpan={columns.length}
                >
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Box>

      {pagination && data.length > 0 && (
        <div className="data-table-footer">
          <div className="data-table-page-info">
            Showing{" "}
            {table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1}
            {"–"}
            {Math.min(
              (table.getState().pagination.pageIndex + 1) *
                table.getState().pagination.pageSize,
              table.getFilteredRowModel().rows.length
            )}{" "}
            of {table.getFilteredRowModel().rows.length.toLocaleString("en-IN")}
          </div>

          <div className="data-table-pagination">
            <label className="data-table-page-size">
              <span>Rows</span>
              <select
                aria-label="Rows per page"
                value={table.getState().pagination.pageSize}
                onChange={(event) => table.setPageSize(Number(event.target.value))}
              >
                {[10, 25, 50, 100].map((pageSize) => (
                  <option key={pageSize} value={pageSize}>
                    {pageSize}
                  </option>
                ))}
              </select>
            </label>

            <span className="data-table-page-count">
              Page {table.getState().pagination.pageIndex + 1} of {pageCount}
            </span>

            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="First page"
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronsLeft aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Last page"
              onClick={() => table.setPageIndex(pageCount - 1)}
              disabled={!table.getCanNextPage()}
            >
              <ChevronsRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </Box>
  );
}
