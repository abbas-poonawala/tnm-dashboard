
import type { ReactNode } from "react";
import "./FilterToolbar.css";

type FilterToolbarProps = {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filters?: ReactNode;
  actions?: ReactNode;
};

export default function FilterToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  filters,
  actions,
}: FilterToolbarProps) {
  return (
    <div className="filter-toolbar">
      <div className="filter-toolbar-main">
        <label className="filter-search">
          <span className="filter-search-icon" aria-hidden="true">
            ⌕
          </span>

          <input
            type="search"
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={searchPlaceholder}
          />
        </label>

        {filters && (
          <div className="filter-toolbar-filters">
            {filters}
          </div>
        )}
      </div>

      {actions && (
        <div className="filter-toolbar-actions">
          {actions}
        </div>
      )}
    </div>
  );
}
