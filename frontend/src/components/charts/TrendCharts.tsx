import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceArea,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ChartFrame from "./ChartFrame";
import { formatCount, formatCurrency } from "../../lib/format";
import { formatDateLabel } from "../../lib/dates";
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

type PeriodPlotProps = {
  data: Array<{ period_start: string; period_label?: string }>;
  headline: string;
  caption: string;
  excludedCount: number;
  percent?: boolean;
  counts?: boolean;
  children: ReactNode;
};

function PeriodPlot({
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
          interval={0}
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
        <Tooltip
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

export function RevenueBillsChart({
  rows,
  excludedCount,
}: {
  rows: SalesTrendRow[];
  excludedCount: number;
}) {
  const revenue = rows.reduce((sum, row) => sum + row.collected_revenue, 0);
  const bills = rows.reduce((sum, row) => sum + row.bill_count, 0);

  return (
    <PeriodPlot
      data={rows}
      headline={`Revenue and bills by month totaled ${formatCurrency(revenue)} across ${formatCount(bills)} bills`}
      caption="Month-to-date revenue and bill comparison"
      excludedCount={excludedCount}
      counts
    >
      <Line
        type="monotone"
        dataKey="collected_revenue"
        name="Collected revenue"
        stroke="var(--chart-1)"
        strokeWidth={2}
        dot={false}
      />
      <Bar
        yAxisId="right"
        dataKey="bill_count"
        name="Bills"
        fill="var(--chart-3)"
        radius={[4, 4, 0, 0]}
      />
    </PeriodPlot>
  );
}

export function ChargesChart({
  rows,
  excludedCount,
}: {
  rows: SalesTrendRow[];
  excludedCount: number;
}) {
  const charges = rows.reduce(
    (sum, row) => sum + row.courier_charges + row.gpay_charges,
    0
  );

  return (
    <PeriodPlot
      data={rows}
      headline={`Courier and GPay charges totaled ${formatCurrency(charges)} across ${rows.length} periods`}
      caption="Collected revenue with courier and GPay charges"
      excludedCount={excludedCount}
    >
      <Bar
        dataKey="collected_revenue"
        name="Collected revenue"
        stackId="charges"
        fill="var(--chart-1)"
      />
      <Bar
        dataKey="courier_charges"
        name="Courier charges"
        stackId="charges"
        fill="var(--chart-3)"
      />
      <Bar
        dataKey="gpay_charges"
        name="GPay charges"
        stackId="charges"
        fill="var(--chart-5)"
        radius={[4, 4, 0, 0]}
      />
    </PeriodPlot>
  );
}

export function ProfitPerBillChart({
  rows,
  excludedCount,
}: {
  rows: SalesTrendRow[];
  excludedCount: number;
}) {
  const latest = rows.at(-1)?.profit_per_bill;

  return (
    <PeriodPlot
      data={rows}
      headline={`Profit per bill across ${rows.length} periods${latest === undefined ? "" : `; latest ${formatCurrency(latest)}`}`}
      caption="Recorded item profit divided by bill count"
      excludedCount={excludedCount}
    >
      <Bar
        dataKey="profit_per_bill"
        name="Profit per bill"
        fill="var(--chart-1)"
        radius={[4, 4, 0, 0]}
      />
    </PeriodPlot>
  );
}

export function GrossMarginChart({
  rows,
  target,
  excludedCount,
}: {
  rows: MarginTrendRow[];
  target: number;
  excludedCount: number;
}) {
  const latest = rows.at(-1)?.gross_margin_percent;

  return (
    <PeriodPlot
      data={rows}
      headline={`Gross margin by month across ${rows.length} periods${latest === null || latest === undefined ? "" : `; latest ${latest.toFixed(2)}%`}`}
      caption={`Recorded margin with a ${target}% target`}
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
      <Line
        type="monotone"
        dataKey="gross_margin_percent"
        name="Gross margin"
        stroke="var(--chart-1)"
        strokeWidth={2}
        dot={false}
        connectNulls={false}
      />
    </PeriodPlot>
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
        <Tooltip formatter={(value) => [formatCount(Number(value))]} />
        <Bar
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
    <PeriodPlot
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
      <Line
        type="monotone"
        dataKey="collected_revenue"
        name="Collected revenue"
        stroke="var(--chart-1)"
        strokeWidth={2}
        dot={false}
      />
    </PeriodPlot>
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
        <Pie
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
        </Pie>
        <Tooltip formatter={(value) => [formatCurrency(Number(value))]} />
        <Legend />
      </PieChart>
    </ChartFrame>
  );
}
