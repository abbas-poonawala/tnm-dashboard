import { useMemo, useState } from "react";
import DataTable, { type TableColumn } from "../DataTable";
import SectionHeader from "../SectionHeader";
import StateMessage from "../StateMessage";
import {
  AddToRestockButton,
  RestockBadge,
  RestockItemCell,
  StockLocationCell,
} from "./RestockShared";
import type { RestockAnalysisRow, RestockAnalysisResponse } from "../../services/api";
import { formatCount } from "../../lib/format";

type LowStockProps = {
  result: RestockAnalysisResponse;
  selected: Set<string>;
  onAdd: (row: RestockAnalysisRow) => void;
};

export default function LowStock({ result, selected, onAdd }: LowStockProps) {
  const [location, setLocation] = useState("all");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const groups = useMemo(() => result.categories
    .map((group) => ({
      ...group,
      items: group.items.filter((row) => (
        location === "all"
        || location === "all_low"
          ? location !== "all_low" || row.low_status === "all_low"
          : row.low_locations.includes(location)
      )),
    }))
    .filter((group) => group.items.length > 0), [result.categories, location]);

  const columns: TableColumn<RestockAnalysisRow>[] = [
    {
      key: "item",
      label: "Item / shade",
      sortable: false,
      render: (_value, row) => <RestockItemCell row={row} />,
    },
    {
      key: "hook_stock",
      label: "Hook",
      align: "right",
      render: (_value, row) => (
        <StockLocationCell
          units={row.hook_stock}
          packetSize={row.packet_size}
          low={row.low_locations.includes("hook")}
        />
      ),
    },
    {
      key: "loft_units",
      label: "Loft",
      align: "right",
      render: (_value, row) => (
        <StockLocationCell
          units={row.loft_units}
          packetSize={row.packet_size}
          low={row.low_locations.includes("loft")}
        />
      ),
    },
    {
      key: "bhiwandi_units",
      label: "Bhiwandi",
      align: "right",
      render: (_value, row) => (
        <StockLocationCell
          units={row.bhiwandi_units}
          packets={row.hook_bhiwandi}
          packetSize={row.packet_size}
          low={row.low_locations.includes("bhiwandi")}
        />
      ),
    },
    {
      key: "total_stock_units",
      label: "Total units",
      align: "right",
      render: (value) => formatCount(value as number | null),
    },
    {
      key: "suggested_source",
      label: "Suggested source",
      sortable: false,
      render: (_value, row) => (
        <span className="restock-source">
          {row.suggested_source === "loft_or_bhiwandi"
            ? "Loft or Bhiwandi"
            : row.suggested_source === "review"
              ? "Check data"
              : row.suggested_source.charAt(0).toUpperCase() + row.suggested_source.slice(1)}
        </span>
      ),
    },
    {
      key: "recommendation",
      label: "Advice",
      sortable: false,
      render: (_value, row) => <RestockBadge row={row} />,
    },
    {
      key: "key",
      label: "Smart list",
      sortable: false,
      render: (_value, row) => (
        <AddToRestockButton
          row={row}
          selected={selected.has(row.key)}
          onAdd={onAdd}
        />
      ),
    },
  ];

  function toggleCategory(category: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  return (
    <section>
      <SectionHeader
        title="Low stock by category"
        description="Every shade with Hook Stock below the minimum. Loft and Bhiwandi are shown in packets and converted units."
        action={(
          <label className="restock-inline-filter">
            <span>Show</span>
            <select value={location} onChange={(event) => setLocation(event.target.value)}>
              <option value="all">All low-hook items</option>
              <option value="hook">Low on hooks</option>
              <option value="loft">Also low in loft</option>
              <option value="bhiwandi">Also low in Bhiwandi</option>
              <option value="all_low">Low everywhere</option>
            </select>
          </label>
        )}
      />
      {groups.length === 0 ? (
        <StateMessage variant="empty">
          No items match this stock filter. Try showing all low-hook items.
        </StateMessage>
      ) : groups.map((group) => {
        const isCollapsed = collapsed.has(group.category);
        return (
          <section className="restock-category" key={group.category}>
            <button
              type="button"
              className="restock-category-heading"
              onClick={() => toggleCategory(group.category)}
              aria-expanded={!isCollapsed}
            >
              <span>
                <strong>{group.category}</strong>
                <small>
                  {formatCount(group.items.length)} shown · {formatCount(group.hook_low)} low on hooks · {formatCount(group.critical)} to restock
                </small>
              </span>
              <span aria-hidden="true">{isCollapsed ? "+" : "−"}</span>
            </button>
            {!isCollapsed && (
              <DataTable
                columns={columns}
                data={group.items}
                rowKey={(row) => row.key}
                emptyMessage="No matching items."
              />
            )}
          </section>
        );
      })}
    </section>
  );
}
