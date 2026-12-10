import {
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  PieChart,
  ReferenceArea,
  XAxis,
  YAxis,
} from "recharts";
import { ChartBar, ChartLine, ChartPie, ChartTooltip } from "./ChartMotion";
import ChartFrame from "./ChartFrame";
import TrendPeriodPlot from "./TrendPeriodPlot";
import { formatCount, formatCurrency } from "../../lib/format";
import type { TrendsResponse } from "../../services/api";

export type SalesTrendRow = Omit<
  TrendsResponse["series"][number],
  "collected_revenue" | "courier_charges" | "gpay_charges" | "profit_per_bill"
> & {
  collected_revenue: number;
  courier_charges: number;
  gpay_charges: number;
  profit_per_bill: number;
  period_label?: string;
  comparison?: string;
};

export type MarginTrendRow = {
  period_start: string;
  period_label?: string;
  gross_margin_percent: number | null;
};

export type FestivalTrendRow = {
  period_start: string;
  period_label?: string;
  collected_revenue: number;
};

export type WeekdayRow = TrendsResponse["weekday_totals"][number];
export type PaymentPoint = { name: string; value: number };

export function RevenueBillsChart({
  rows,
  periodLabel,
  excludedCount,
}: {
  rows: SalesTrendRow[];
  periodLabel: string;
  excludedCount: number;
}) {
  const revenue = rows.reduce((sum, row) => sum + row.collected_revenue, 0);
  const bills = rows.reduce((sum, row) => sum + row.bill_count, 0);

  return (
    <TrendPeriodPlot
      data={rows}
      headline={`Revenue and bills by ${periodLabel} totaled ${formatCurrency(revenue)} across ${formatCount(bills)} bills`}
      caption={`Collected revenue and bill comparison by ${periodLabel}`}
      excludedCount={excludedCount}
      counts
    >
      <ChartLine
        type="monotone"
        dataKey="collected_revenue"
        name="Collected revenue"
        stroke="var(--chart-1)"
        strokeWidth={2}
        dot={false}
      />
      <ChartBar
        yAxisId="right"
        dataKey="bill_count"
        name="Bills"
        fill="var(--chart-3)"
        radius={[4, 4, 0, 0]}
      />
    </TrendPeriodPlot>
  );
}

export function ChargesChart({
  rows,
  periodLabel,
  excludedCount,
}: {
  rows: SalesTrendRow[];
  periodLabel: string;
  excludedCount: number;
}) {
  const charges = rows.reduce(
    (sum, row) => sum + row.courier_charges + row.gpay_charges,
    0
  );

  return (
    <TrendPeriodPlot
      data={rows}
      headline={`Courier and GPay charges totaled ${formatCurrency(charges)} across ${rows.length} periods`}
      caption={`Collected revenue with courier and GPay charges by ${periodLabel}`}
      excludedCount={excludedCount}
    >
      <ChartBar
        dataKey="collected_revenue"
        name="Collected revenue"
        stackId="charges"
        fill="var(--chart-1)"
      />
      <ChartBar
        dataKey="courier_charges"
        name="Courier charges"
        stackId="charges"
        fill="var(--chart-3)"
      />
      <ChartBar
        dataKey="gpay_charges"
        name="GPay charges"
        stackId="charges"
        fill="var(--chart-5)"
        radius={[4, 4, 0, 0]}
      />
    </TrendPeriodPlot>
  );
}

export function ProfitPerBillChart({
  rows,
  periodLabel,
  excludedCount,
}: {
  rows: SalesTrendRow[];
  periodLabel: string;
  excludedCount: number;
}) {
  const latest = rows.at(-1)?.profit_per_bill;

  return (
    <TrendPeriodPlot
      data={rows}
      headline={`Profit per bill across ${rows.length} periods${latest === undefined ? "" : `; latest ${formatCurrency(latest)}`}`}
      caption={`Recorded item profit divided by bill count by ${periodLabel}`}
      excludedCount={excludedCount}
    >
      <ChartBar
        dataKey="profit_per_bill"
        name="Profit per bill"
        fill="var(--chart-1)"
        radius={[4, 4, 0, 0]}
      />
    </TrendPeriodPlot>
  );
}

export function GrossMarginChart({
  rows,
  target,
  periodLabel,
  excludedCount,
}: {
  rows: MarginTrendRow[];
  target: number;
  periodLabel: string;
  excludedCount: number;
}) {
  const latest = rows.at(-1)?.gross_margin_percent;

  return (
    <TrendPeriodPlot
      data={rows}
      headline={`Gross margin by ${periodLabel} across ${rows.length} periods${latest === null || latest === undefined ? "" : `; latest ${latest.toFixed(2)}%`}`}
      caption={`Recorded margin by ${periodLabel} with a ${target}% target`}
      excludedCount={excludedCount}
      percent
    >
      <ReferenceArea
        y1={target}
        y2={target + 5}
        fill="var(--color-amber)"
        fillOpacity={0.15}
        ifOverflow="extendDomain"
      />
      <ChartLine
        type="monotone"
        dataKey="gross_margin_percent"
        name="Gross margin"
        stroke="var(--chart-1)"
        strokeWidth={2}
        dot={false}
        connectNulls={false}
      />
    </TrendPeriodPlot>
  );
}

export function WeekdayChart({
  rows,
  excludedCount,
}: {
  rows: WeekdayRow[];
  excludedCount: number;
}) {
  const total = rows.reduce((sum, row) => sum + row.bill_count, 0);

  return (
    <ChartFrame
      headline={`Bills by weekday totaled ${formatCount(total)} bills across ${rows.length} weekdays`}
      caption="Bill totals grouped by weekday"
      excludedCount={excludedCount}
      height={260}
    >
      <BarChart data={rows}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="weekday" tickLine={false} axisLine={false} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <ChartTooltip formatter={(value) => [formatCount(Number(value))]} />
        <ChartBar
          dataKey="bill_count"
          name="Bills"
          fill="var(--chart-1)"
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ChartFrame>
  );
}

export function FestivalChart({
  rows,
  festivals,
  excludedCount,
}: {
  rows: FestivalTrendRow[];
  festivals: TrendsResponse["festivals"];
  excludedCount: number;
}) {
  const total = rows.reduce((sum, row) => sum + row.collected_revenue, 0);

  return (
    <TrendPeriodPlot
      data={rows}
      headline={`Daily collected revenue totaled ${formatCurrency(total)} across ${rows.length} days`}
      caption="Daily revenue with festive-period bands"
      excludedCount={excludedCount}
    >
      {festivals.map((event) => (
        <ReferenceArea
          key={`${event.name}-${event.start}`}
          x1={event.start}
          x2={event.end}
          fill="var(--color-amber)"
          fillOpacity={0.15}
          ifOverflow="extendDomain"
        />
      ))}
      <ChartLine
        type="monotone"
        dataKey="collected_revenue"
        name="Collected revenue"
        stroke="var(--chart-1)"
        strokeWidth={2}
        dot={false}
      />
    </TrendPeriodPlot>
  );
}

export function PaymentMixChart({
  rows,
  excludedCount,
}: {
  rows: PaymentPoint[];
  excludedCount: number;
}) {
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const palette = [
    "var(--chart-1)",
    "var(--chart-2)",
    "var(--chart-3)",
    "var(--chart-4)",
    "var(--chart-5)",
    "var(--color-muted)",
  ];

  return (
    <ChartFrame
      headline={`Revenue share by payment mode totaled ${formatCurrency(total)} across ${rows.length} groups`}
      caption="Revenue share by payment mode"
      excludedCount={excludedCount}
    >
      <PieChart>
        <ChartPie
          data={rows}
          dataKey="value"
          nameKey="name"
          innerRadius={70}
          outerRadius={110}
          label
        >
          {rows.map((entry, index) => (
            <Cell key={entry.name} fill={palette[index % palette.length]} />
          ))}
        </ChartPie>
        <ChartTooltip formatter={(value) => [formatCurrency(Number(value))]} />
        <Legend />
      </PieChart>
    </ChartFrame>
  );
}
