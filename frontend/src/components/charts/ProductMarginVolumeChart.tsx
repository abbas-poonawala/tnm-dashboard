import {
  CartesianGrid,
  ReferenceLine,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ChartFrame from "./ChartFrame";
import { formatCount, formatCurrency } from "../../lib/format";

export type MarginVolumePoint = {
  name: string;
  revenue: number;
  margin: number;
};

type ProductMarginVolumeChartProps = {
  rows: MarginVolumePoint[];
  sourceRowCount: number;
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export default function ProductMarginVolumeChart({
  rows,
  sourceRowCount,
}: ProductMarginVolumeChartProps) {
  const medianRevenue = median(rows.map((row) => row.revenue));
  const medianMargin = median(rows.map((row) => row.margin));
  const excludedCount = Math.max(0, sourceRowCount - rows.length);

  return (
    <ChartFrame
      headline={`Revenue versus margin for ${formatCount(rows.length)} product records`}
      caption="Recorded revenue and margin, with median reference lines"
      excludedCount={excludedCount}
      height={320}
    >
      <ScatterChart>
        <CartesianGrid stroke="var(--border-subtle)" />
        <XAxis
          dataKey="revenue"
          name="Revenue"
          tickFormatter={(value: number) => formatCurrency(value)}
        />
        <YAxis dataKey="margin" name="Margin" unit="%" />
        <Tooltip
          formatter={(value, name) =>
            name === "Revenue"
              ? formatCurrency(Number(value))
              : `${Number(value).toFixed(2)}%`
          }
        />
        {medianRevenue !== null && (
          <ReferenceLine
            x={medianRevenue}
            stroke="var(--color-amber)"
            strokeDasharray="4 4"
            label="Median revenue"
          />
        )}
        {medianMargin !== null && (
          <ReferenceLine
            y={medianMargin}
            stroke="var(--color-amber)"
            strokeDasharray="4 4"
            label="Median margin"
          />
        )}
        <Scatter data={rows} fill="var(--chart-1)" />
      </ScatterChart>
    </ChartFrame>
  );
}
