import type { ReactNode } from "react";
import { Search } from "lucide-react";
import Stack from "@mui/material/Stack";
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
    <Stack
      className="filter-toolbar"
      direction={{ xs: "column", md: "row" }}
      spacing={{ xs: 1.75, md: 1.25 }}
      useFlexGap
      sx={{ alignItems: { xs: "stretch", md: "center" }, justifyContent: "space-between" }}
    >
      <Stack
        className="filter-toolbar-main"
        direction="row"
        spacing={1.25}
        useFlexGap
        sx={{ flex: 1, minWidth: 0, justifyContent: { md: "flex-end" } }}
      >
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
      </Stack>

      {actions && <div className="filter-toolbar-actions">{actions}</div>}
    </Stack>
  );
}
