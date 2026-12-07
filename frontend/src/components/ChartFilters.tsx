import type { ReactNode } from "react";
import type { TopN } from "../hooks/useFilteredRows";

type ChartFiltersProps = {
  search: string;
  onSearch: (value: string) => void;
  topN: TopN;
  onTopN: (value: TopN) => void;
  children?: ReactNode;
};

export default function ChartFilters({ search, onSearch, topN, onTopN, children }: ChartFiltersProps) {
  return (
    <div className="analytics-filter-toolbar">
      <label>
        <span>Search</span>
        <input
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Name or shade"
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
          <option value={10}>Top 10</option>
          <option value={20}>Top 20</option>
          <option value={50}>Top 50</option>
        </select>
      </label>
      {children}
    </div>
  );
}