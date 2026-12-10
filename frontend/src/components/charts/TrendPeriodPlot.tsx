import type { ReactNode } from "react";
import {
  CartesianGrid,
  ComposedChart,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip } from "./ChartMotion";
import ChartFrame from "./ChartFrame";
import { formatCount, formatCurrency } from "../../lib/format";
import { formatDateLabel } from "../../lib/dates";

type PeriodPlotProps = {
  data: Array<{ period_start: string; period_label?: string }>;
  headline: string;
  caption: string;
  excludedCount: number;
  percent?: boolean;
  counts?: boolean;
  children: ReactNode;
};

export default function TrendPeriodPlot({
  data,
  headline,
  caption,
  excludedCount,
  percent = false,
  counts = false,
  children,
}: PeriodPlotProps) {
  const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;
  const labelFor = (value: string, index: number) =>
    data[index]?.period_label ?? formatDateLabel(value);

  return (
    <ChartFrame
      headline={headline}
      caption={caption}
      excludedCount={excludedCount}
    >
      <ComposedChart data={data}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis
          dataKey="period_start"
          tickFormatter={(value, index) => labelFor(String(value), index)}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          minTickGap={24}
          angle={-25}
          textAnchor="end"
          height={60}
        />
        <YAxis
          yAxisId="left"
          tickFormatter={percent ? (value: number) => `${value}%` : money}
          tickLine={false}
          axisLine={false}
          width={70}
        />
        {counts && (
          <YAxis
            yAxisId="right"
            orientation="right"
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={45}
          />
        )}
        <ChartTooltip
          labelFormatter={(value) =>
            data.find((row) => row.period_start === value)?.period_label ??
            formatDateLabel(String(value))
          }
          formatter={(value, name) => [
            percent
              ? `${Number(value).toFixed(2)}%`
              : name === "Bills"
                ? formatCount(Number(value))
                : formatCurrency(Number(value)),
            name,
          ]}
        />
        {children}
      </ComposedChart>
    </ChartFrame>
  );
}
