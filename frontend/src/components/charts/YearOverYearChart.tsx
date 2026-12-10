import {
  Legend,
} from "recharts";
import { ChartLine } from "./ChartMotion";
import { formatCurrency } from "../../lib/format";
import { formatDateLabel } from "../../lib/dates";
import TrendPeriodPlot from "./TrendPeriodPlot";

export type YearOverYearRow = {
  period_start: string;
  previous_year_period_start: string;
  collected_revenue: number;
  previous_year_collected_revenue: number;
};

export default function YearOverYearChart({
  rows,
  excludedCount,
}: {
  rows: YearOverYearRow[];
  excludedCount: number;
}) {
  const current = rows.reduce((sum, row) => sum + row.collected_revenue, 0);
  const previous = rows.reduce(
    (sum, row) => sum + row.previous_year_collected_revenue,
    0
  );
  const change = previous === 0 ? null : ((current - previous) / previous) * 100;

  return (
    <TrendPeriodPlot
      data={rows.map((row) => ({
        ...row,
        period_label: `${formatDateLabel(row.period_start)} vs ${formatDateLabel(row.previous_year_period_start)}`,
      }))}
      headline={`Year-over-year collected revenue is ${formatCurrency(current)} compared with ${formatCurrency(previous)} in the prior-year periods${change === null ? "" : `, a ${change >= 0 ? "+" : ""}${change.toFixed(1)}% change`}`}
      caption="Collected revenue against the matching prior-year periods"
      excludedCount={excludedCount}
    >
      <Legend />
      <ChartLine
        type="monotone"
        dataKey="collected_revenue"
        name="Selected period"
        stroke="var(--chart-1)"
        strokeWidth={2}
        dot={false}
        connectNulls={false}
      />
      <ChartLine
        type="monotone"
        dataKey="previous_year_collected_revenue"
        name="Prior year"
        stroke="var(--chart-3)"
        strokeWidth={2}
        strokeDasharray="5 5"
        dot={false}
        connectNulls={false}
      />
    </TrendPeriodPlot>
  );
}
