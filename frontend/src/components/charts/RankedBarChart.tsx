import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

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
};

export default function RankedBarChart({
  rows,
  unit = "",
  target,
  targetLabel = "Target",
  height = 360,
  showCumulative = false,
  valueLabel,
}: RankedBarChartProps) {
  // screen readers get the chart purpose and its highest value.
  const topRow = rows[0];
  const chartLabel = `${valueLabel ?? "Value"} ranked chart with ${rows.length} rows${
    topRow
      ? `. Highest: ${topRow.name}, ${topRow.value?.toLocaleString("en-IN") ?? "no value"}${unit}`
      : ""
  }`;

  if (showCumulative) {
    return (
      <div className="analytics-chart" role="img" aria-label={chartLabel}>
        <ResponsiveContainer width="100%" height={height}>
          <ComposedChart data={rows}>
            <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
            <XAxis dataKey="name" hide />
            <YAxis yAxisId="left" />
            <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" />
            <Tooltip />
            <Bar
              yAxisId="left"
              dataKey="value"
              fill="var(--chart-1)"
              name={valueLabel ?? "Revenue"}
            />
            <Line
              yAxisId="right"
              dataKey="cumulative"
              stroke="var(--color-amber)"
              name="Cumulative %"
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className="analytics-chart" role="img" aria-label={chartLabel}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={rows} layout="vertical">
          <CartesianGrid stroke="var(--border-subtle)" horizontal={false} />
          <XAxis type="number" unit={unit} />
          <YAxis type="category" dataKey="name" width={180} />
          <Tooltip
            labelFormatter={(label, payload) =>
              payload[0]?.payload?.tooltipLabel ?? label
            }
          />
          <Bar dataKey="value" fill="var(--chart-1)" name={valueLabel} />
          {target !== undefined && (
            <ReferenceLine x={target} stroke="var(--color-amber)" label={targetLabel} />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
