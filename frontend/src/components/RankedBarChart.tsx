import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type RankedRow = { name: string; value: number | null };

type RankedBarChartProps = {
  rows: RankedRow[];
  unit?: string;
  target?: number;
  targetLabel?: string;
  height?: number;
};

export default function RankedBarChart({
  rows,
  unit = "",
  target,
  targetLabel = "Target",
  height = 360,
}: RankedBarChartProps) {
  return (
    <div className="analytics-chart">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={rows} layout="vertical">
          <CartesianGrid stroke="var(--border-subtle)" horizontal={false} />
          <XAxis type="number" unit={unit} />
          <YAxis type="category" dataKey="name" width={180} />
          <Tooltip />
          <Bar dataKey="value" fill="var(--chart-1)" />
          {target !== undefined && (
            <ReferenceLine x={target} stroke="var(--color-amber)" label={targetLabel} />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}