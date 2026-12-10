import {
  BarChart,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { ChartBar, ChartLine, ChartTooltip } from "./ChartMotion";
import ChartFrame from "./ChartFrame";
import { formatCount } from "../../lib/format";

export type RankedRow = {
  name: string;
  tooltipLabel?: string;
  value: number | null;
  cumulative?: number | null;
};

type RankedBarChartProps = {
  rows: RankedRow[];
  unit?: string;
  target?: number;
  targetLabel?: string;
  height?: number;
  showCumulative?: boolean;
  valueLabel?: string;
  excludedCount?: number;
};

export default function RankedBarChart({
  rows,
  unit = "",
  target,
  targetLabel = "Target",
  height = 360,
  showCumulative = false,
  valueLabel,
  excludedCount = 0,
}: RankedBarChartProps) {
  const topRow = rows[0];
  const headline = `${valueLabel ?? "Value"} ranked chart with ${formatCount(rows.length)} rows${
    topRow
      ? `. Highest: ${topRow.name}, ${topRow.value?.toLocaleString("en-IN") ?? "no value"}${unit}`
      : ""
  }`;

  if (showCumulative) {
    return (
      <ChartFrame
        headline={headline}
        caption="Revenue concentration and cumulative share"
        excludedCount={excludedCount}
        height={height}
      >
        <ComposedChart data={rows}>
          <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
          <XAxis dataKey="name" hide />
          <YAxis yAxisId="left" />
          <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" />
          <ChartTooltip />
          <ChartBar
            yAxisId="left"
            dataKey="value"
            fill="var(--chart-1)"
            name={valueLabel ?? "Revenue"}
          />
          <ChartLine
            yAxisId="right"
            dataKey="cumulative"
            stroke="var(--color-amber)"
            name="Cumulative %"
            dot={false}
          />
        </ComposedChart>
      </ChartFrame>
    );
  }

  return (
    <ChartFrame
      headline={headline}
      caption={valueLabel ? `${valueLabel} ranking` : "Ranked values"}
      excludedCount={excludedCount}
      height={height}
    >
      <BarChart data={rows} layout="vertical">
        <CartesianGrid stroke="var(--border-subtle)" horizontal={false} />
        <XAxis type="number" unit={unit} />
        <YAxis type="category" dataKey="name" width={180} />
        <ChartTooltip
          labelFormatter={(label, payload) =>
            payload[0]?.payload?.tooltipLabel ?? label
          }
        />
        <ChartBar dataKey="value" fill="var(--chart-1)" name={valueLabel} />
        {target !== undefined && (
          <ReferenceLine
            x={target}
            stroke="var(--color-amber)"
            label={targetLabel}
          />
        )}
      </BarChart>
    </ChartFrame>
  );
}
