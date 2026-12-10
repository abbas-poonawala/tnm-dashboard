import type { ReactNode } from "react";
import {
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { ChartBar, ChartTooltip } from "./ChartMotion";
import ChartFrame from "./ChartFrame";
import StateMessage from "../StateMessage";
import { formatCount, formatCurrency } from "../../lib/format";
import type { InventoryCategoryMetrics } from "../../services/api";

function CategoryFrame({
  rows,
  headline,
  caption,
  excludedCount,
  children,
}: {
  rows: Array<{ category: string }>;
  headline: string;
  caption: string;
  excludedCount: number;
  children: ReactNode;
}) {
  return (
    <ChartFrame
      headline={headline}
      caption={caption}
      excludedCount={excludedCount}
      height={Math.max(280, rows.length * 42 + 70)}
    >
      <BarChart data={rows} layout="vertical" margin={{ right: 18 }}>
        <CartesianGrid stroke="var(--border-subtle)" horizontal={false} />
        <XAxis type="number" tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="category"
          width={110}
          tickLine={false}
          axisLine={false}
        />
        <ChartTooltip
          formatter={(value, name) => [
            name === "Stock units" || name === "Days of stock"
              ? formatCount(Number(value))
              : name === "Sell-through"
                ? `${Number(value).toFixed(2)}%`
                : formatCurrency(Number(value)),
            name,
          ]}
        />
        {children}
      </BarChart>
    </ChartFrame>
  );
}

export function StockByCategoryChart({
  rows,
  excludedCount,
}: {
  rows: InventoryCategoryMetrics[];
  excludedCount: number;
}) {
  const total = rows.reduce((sum, row) => sum + row.stock_units, 0);
  return (
    <CategoryFrame
      rows={rows}
      headline={`Known stock on hand totaled ${formatCount(total)} units across ${rows.length} categories`}
      caption="Known stock units by category"
      excludedCount={excludedCount}
    >
      <ChartBar dataKey="stock_units" name="Stock units" fill="var(--chart-1)" radius={[0, 4, 4, 0]} />
    </CategoryFrame>
  );
}

export function InventoryValueChart({
  rows,
  excludedCount,
}: {
  rows: InventoryCategoryMetrics[];
  excludedCount: number;
}) {
  const valued = rows.filter((row) => row.stock_value_at_cost !== null && row.stock_value_at_cash_retail !== null);
  if (valued.length === 0) {
    return (
      <StateMessage variant="empty">
        No stock values to show. Each category needs both cost and cash retail values before it can be included.
      </StateMessage>
    );
  }

  const cost = valued.reduce((sum, row) => sum + Number(row.stock_value_at_cost), 0);
  const retail = valued.reduce((sum, row) => sum + Number(row.stock_value_at_cash_retail), 0);
  return (
    <CategoryFrame
      rows={valued}
      headline={`Known stock cost totaled ${formatCurrency(cost)} compared with ${formatCurrency(retail)} at cash retail`}
      caption="Stock value at cost compared with cash retail by category"
      excludedCount={excludedCount}
    >
      <Legend />
      <ChartBar dataKey="stock_value_at_cost" name="Cost value" fill="var(--chart-1)" radius={[0, 4, 4, 0]} />
      <ChartBar dataKey="stock_value_at_cash_retail" name="Cash retail value" fill="var(--chart-3)" radius={[0, 4, 4, 0]} />
    </CategoryFrame>
  );
}

export function DaysOfStockChart({
  rows,
  excludedCount,
}: {
  rows: InventoryCategoryMetrics[];
  excludedCount: number;
}) {
  const measurable = rows
    .filter((row) => row.days_of_stock !== null)
    .map((row) => ({ ...row, days_of_stock: Number(row.days_of_stock) }))
    .sort((a, b) => a.days_of_stock - b.days_of_stock);
  const lowest = measurable[0];
  return (
    <CategoryFrame
      rows={measurable}
      headline={`Days of stock left is lowest for ${lowest?.category ?? "the selected categories"} at ${formatCount(lowest?.days_of_stock)} days`}
      caption="Days of stock left by category, with a 14-day reference line"
      excludedCount={excludedCount}
    >
      <ReferenceLine x={14} stroke="var(--color-amber)" strokeDasharray="5 5" />
      <ChartBar dataKey="days_of_stock" name="Days of stock" fill="var(--chart-2)" radius={[0, 4, 4, 0]} />
    </CategoryFrame>
  );
}

export function SellThroughChart({
  rows,
  excludedCount,
}: {
  rows: InventoryCategoryMetrics[];
  excludedCount: number;
}) {
  const measurable = rows
    .filter((row) => row.sell_through_percent !== null)
    .map((row) => ({
      category: row.category,
      sell_through: Number(row.sell_through_percent),
      units_sold: Number(row.units_sold),
      stock_units: row.stock_units,
    }))
    .sort((a, b) => b.sell_through - a.sell_through);
  const sold = measurable.reduce((sum, row) => sum + row.units_sold, 0);
  const available = measurable.reduce((sum, row) => sum + row.units_sold + row.stock_units, 0);
  const overall = available ? (sold / available) * 100 : null;
  return (
    <CategoryFrame
      rows={measurable}
      headline={`Sell-through across measurable categories is ${overall === null ? "unavailable" : `${overall.toFixed(2)}%`}`}
      caption="Units sold divided by units sold plus current stock"
      excludedCount={excludedCount}
    >
      <ChartBar dataKey="sell_through" name="Sell-through" fill="var(--chart-1)" radius={[0, 4, 4, 0]} />
    </CategoryFrame>
  );
}
