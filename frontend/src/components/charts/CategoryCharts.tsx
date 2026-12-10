import {
  CartesianGrid,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { ChartLine, ChartTooltip, ChartTreemap } from "./ChartMotion";
import ChartFrame from "./ChartFrame";
import { formatCurrency } from "../../lib/format";

export type CategorySharePoint = {
  name: string;
  value: number;
};

export type CategoryTrendPoint = {
  period_start: string;
  [category: string]: string | number | null;
};

type ExcludedProps = { excludedCount: number };

export function CategoryTreemapChart({
  rows,
  excludedCount,
}: ExcludedProps & { rows: CategorySharePoint[] }) {
  const total = rows.reduce((sum, row) => sum + row.value, 0);

  return (
    <ChartFrame
      headline={`Category revenue share totaled ${formatCurrency(total)} across ${rows.length} categories`}
      caption="Share of matched product revenue"
      excludedCount={excludedCount}
    >
      <ChartTreemap
        data={rows}
        dataKey="value"
        nameKey="name"
        stroke="var(--border-subtle)"
        fill="var(--chart-1)"
      >
        <ChartTooltip formatter={(value) => formatCurrency(Number(value))} />
      </ChartTreemap>
    </ChartFrame>
  );
}

export function CategoryTrendChart({
  rows,
  categories,
  excludedCount,
}: ExcludedProps & {
  rows: CategoryTrendPoint[];
  categories: string[];
}) {
  return (
    <ChartFrame
      headline={`Monthly category revenue mix covers ${rows.length} periods and ${categories.length} categories`}
      caption="Monthly revenue mix by category"
      excludedCount={excludedCount}
      height={300}
    >
      <LineChart data={rows}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis
          dataKey="period_start"
          tickFormatter={(value) => String(value).slice(0, 7)}
        />
        <YAxis unit="%" />
        <ChartTooltip formatter={(value) => `${Number(value).toFixed(2)}%`} />
        {categories.map((category, index) => (
          <ChartLine
            key={category}
            dataKey={category}
            stroke={`var(--chart-${(index % 5) + 1})`}
            dot={false}
          />
        ))}
      </LineChart>
    </ChartFrame>
  );
}
