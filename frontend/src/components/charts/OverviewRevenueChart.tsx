import {
  CartesianGrid,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { ChartLine, ChartTooltip } from "./ChartMotion";
import ChartFrame from "./ChartFrame";
import { dateLabel } from "../../lib/dates";
import { formatCurrency } from "../../lib/format";
import type { OverviewAnalytics } from "../../services/api";

type DailyRow = OverviewAnalytics["daily_trend"][number];

type OverviewRevenueChartProps = {
  rows: DailyRow[];
  totalRevenue: string;
  excludedCount: number;
};

export default function OverviewRevenueChart({
  rows,
  totalRevenue,
  excludedCount,
}: OverviewRevenueChartProps) {
  const data = rows.map((row) => ({
    ...row,
    collected_revenue: Number(row.collected_revenue),
    recorded_item_profit: Number(row.recorded_item_profit),
  }));

  return (
    <ChartFrame
      headline={`Daily collected revenue totaled ${formatCurrency(totalRevenue)} across ${data.length} days`}
      caption="Collected revenue and recorded item profit"
      excludedCount={excludedCount}
      height={300}
    >
      <LineChart data={data}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis
          dataKey="date"
          tickFormatter={dateLabel}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tickFormatter={(value: number) => `₹${value.toLocaleString("en-IN")}`}
          tickLine={false}
          axisLine={false}
          width={86}
        />
        <ChartTooltip
          labelFormatter={(value) => dateLabel(String(value))}
          formatter={(value) => [
            formatCurrency(typeof value === "number" ? value : String(value)),
          ]}
        />
        <ChartLine
          type="monotone"
          dataKey="collected_revenue"
          name="Collected revenue"
          stroke="var(--chart-1)"
          strokeWidth={2}
          dot={false}
        />
        <ChartLine
          type="monotone"
          dataKey="recorded_item_profit"
          name="Recorded item profit"
          stroke="var(--color-amber)"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ChartFrame>
  );
}
