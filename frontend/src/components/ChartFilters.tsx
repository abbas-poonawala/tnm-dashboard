import type { ReactNode } from "react";
import type { TopN } from "../hooks/useFilteredRows";

const DEFAULT_TOP_N_OPTIONS: readonly number[] = [10, 20, 50];

type ChartFiltersProps = {
  search: string;
  onSearch: (value: string) => void;
  topN: TopN;
  onTopN: (value: TopN) => void;
  searchLabel?: string;
  searchPlaceholder?: string;
  searchType?: "search" | "text";
  topNOptions?: readonly number[];
  children?: ReactNode;
};

export default function ChartFilters({
  search,
  onSearch,
  topN,
  onTopN,
  searchLabel = "Search",
  searchPlaceholder = "Name or shade",
  searchType = "search",
  topNOptions = DEFAULT_TOP_N_OPTIONS,
  children,
}: ChartFiltersProps) {
  return (
    <div className="analytics-filter-toolbar">
      <label>
        <span>{searchLabel}</span>
        <input
          type={searchType}
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder={searchPlaceholder}
        />
      </label>
      <label>
        <span>Show</span>
        <select
          value={topN}
          onChange={(event) => {
            const value = event.target.value;
            onTopN(value === "all" ? "all" : Number(value));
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
      {children}
    </div>
  );
}
