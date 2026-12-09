import { formatCount } from "../lib/format";
import { Button } from "./ui/button";

type ServerPaginationProps = {
  offset: number;
  pageSize: number;
  total: number;
  loading?: boolean;
  onOffsetChange: (offset: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: readonly number[];
  pageSizeLabel?: string;
  itemLabel?: string;
  emptyMessage?: string;
}; // server side pagination: dividing content into pages and fetching only needed data

export default function ServerPagination({ // dividing content into pages
  offset,
  pageSize,
  total,
  loading = false,
  onOffsetChange,
  onPageSizeChange,
  pageSizeOptions = [],
  pageSizeLabel = "Rows per page",
  itemLabel,
  emptyMessage = "No matching records",
}: ServerPaginationProps) {
  const hasPrevious = offset > 0;
  const hasNext = offset + pageSize < total;
  const summary =
    total > 0
      ? `Showing ${formatCount(offset + 1)}–${formatCount(
          Math.min(offset + pageSize, total)
        )} of ${formatCount(total)}${itemLabel ? ` ${itemLabel}` : ""}`
      : emptyMessage;

  return (
    <div className="transaction-server-pagination">
      <span>{summary}</span>
      <div>
        {onPageSizeChange && (
          <label className="data-table-page-size">
            <span>Show</span>
            <select
              aria-label={pageSizeLabel}
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasPrevious || loading}
          onClick={() => onOffsetChange(Math.max(0, offset - pageSize))}
        >
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasNext || loading}
          onClick={() => onOffsetChange(offset + pageSize)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
