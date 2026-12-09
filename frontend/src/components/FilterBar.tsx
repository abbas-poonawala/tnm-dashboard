import type { ReactNode } from "react";
import { Search } from "lucide-react";
import type { TopN } from "../hooks/useFilteredRows";

const DEFAULT_TOP_N_OPTIONS: readonly number[] = [10, 20, 50];

type FilterBarProps = {
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchLabel?: string;
  searchPlaceholder?: string;
  searchType?: "search" | "text";
  topN?: TopN;
  onTopNChange?: (value: TopN) => void;
  topNOptions?: readonly number[];
  filters?: ReactNode;
  actions?: ReactNode;
};

export default function FilterBar({
  searchValue,
  onSearchChange,
  searchLabel = "Search",
  searchPlaceholder = "Search...",
  searchType = "search",
  topN,
  onTopNChange,
  topNOptions = DEFAULT_TOP_N_OPTIONS,
  filters,
  actions,
}: FilterBarProps) {
  const showSearch = searchValue !== undefined && onSearchChange !== undefined;
  const showTopN = topN !== undefined && onTopNChange !== undefined;

  return (
    <div className="filter-toolbar">
      <div className="filter-toolbar-main">
        {showSearch && (
          <label className="filter-search">
            <Search className="filter-search-icon" size={16} aria-hidden="true" />
            <input
              type={searchType}
              value={searchValue}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchLabel}
            />
          </label>
        )}

        {showTopN && (
          <label>
            <span>Show</span>
            <select
              value={topN}
              onChange={(event) => {
                const value = event.target.value;
                onTopNChange(value === "all" ? "all" : Number(value));
              }}
            >
              <option value="all">All</option>
              {topNOptions.map((option) => (
                <option key={option} value={option}>
                  Top {option}
                </option>
              ))}
            </select>
          </label>
        )}

        {filters && <div className="filter-toolbar-filters">{filters}</div>}
      </div>

      {actions && <div className="filter-toolbar-actions">{actions}</div>}
    </div>
  );
}
