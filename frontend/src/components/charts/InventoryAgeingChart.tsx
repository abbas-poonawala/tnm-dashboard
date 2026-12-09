import {
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ChartFrame from "./ChartFrame";
import { formatCount } from "../../lib/format";

export type AgeingPoint = {
  bucket: string;
  units: number;
};

type InventoryAgeingChartProps = {
  rows: AgeingPoint[];
  productCount: number;
  excludedCount: number;
};

export default function InventoryAgeingChart({
  rows,
  productCount,
  excludedCount,
}: InventoryAgeingChartProps) {
  const totalUnits = rows.reduce((sum, row) => sum + row.units, 0);

  return (
    <ChartFrame
      headline={`Stock units by age bucket totaled ${formatCount(totalUnits)} units across ${productCount} product records`}
      caption="Stock units by age bucket"
      excludedCount={excludedCount}
    >
      <BarChart data={rows}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="bucket" />
        <YAxis allowDecimals={false} />
        <Tooltip
          formatter={(value) => [formatCount(Number(value)), "Stock units"]}
        />
        <Bar dataKey="units" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartFrame>
  );
}
