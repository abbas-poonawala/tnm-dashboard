import {
  CartesianGrid,
  ComposedChart,
  XAxis,
  YAxis,
} from "recharts";
import { ChartBar, ChartLine, ChartTooltip } from "./ChartMotion";
import ChartFrame from "./ChartFrame";
import { formatCount, formatCurrency } from "../../lib/format";

export type SeasonalityRow = {
  month: number;
  month_name: string;
  average_collected_revenue: number;
  average_bill_count: number;
  years: number;
};

export default function SeasonalityChart({
  rows,
  excludedCount,
}: {
  rows: SeasonalityRow[];
  excludedCount: number;
}) {
  const peak = rows.reduce<SeasonalityRow | null>(
    (highest, row) =>
      highest === null || row.average_collected_revenue > highest.average_collected_revenue
        ? row
        : highest,
    null
  );

  return (
    <ChartFrame
      headline={`Average monthly collected revenue peaks in ${peak?.month_name ?? "the selected range"} at ${formatCurrency(peak?.average_collected_revenue)}`}
      caption="Average collected revenue and bill count by calendar month"
      excludedCount={excludedCount}
    >
      <ComposedChart data={rows}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="month_name" tickLine={false} axisLine={false} />
        <YAxis
          yAxisId="revenue"
          tickFormatter={(value: number) => `₹${value.toLocaleString("en-IN")}`}
          tickLine={false}
          axisLine={false}
          width={70}
        />
        <YAxis
          yAxisId="bills"
          orientation="right"
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          width={45}
        />
        <ChartTooltip
          formatter={(value, name) => [
            name === "Average bills"
              ? formatCount(Number(value))
              : formatCurrency(Number(value)),
            name,
          ]}
        />
        <ChartBar
          yAxisId="revenue"
          dataKey="average_collected_revenue"
          name="Average revenue"
          fill="var(--chart-1)"
          radius={[4, 4, 0, 0]}
        />
        <ChartLine
          yAxisId="bills"
          type="monotone"
          dataKey="average_bill_count"
          name="Average bills"
          stroke="var(--chart-3)"
          strokeWidth={2}
          dot={false}
        />
      </ComposedChart>
    </ChartFrame>
  );
}
