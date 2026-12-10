import {
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  XAxis,
  YAxis,
} from "recharts";
import { ChartBar, ChartLine, ChartTooltip } from "./ChartMotion";
import ChartFrame from "./ChartFrame";
import { dateLabel } from "../../lib/dates";
import { formatCount, formatCurrency, formatItemShade } from "../../lib/format";
import type {
  ProfitabilityDiscountLeakage,
  ProfitabilityMarginTrend,
  ProfitabilityWaterfall,
} from "../../services/api";

type WaterfallStep = {
  label: string;
  value: number;
  kind: "total" | "delta";
  color: string;
};

export function ProfitWaterfallChart({ waterfall }: { waterfall: ProfitabilityWaterfall }) {
  const steps: WaterfallStep[] = [
    { label: "Product revenue", value: Number(waterfall.product_revenue), kind: "total", color: "var(--chart-3)" },
    { label: "Implied COGS", value: -Number(waterfall.implied_cogs), kind: "delta", color: "var(--color-red)" },
    { label: "Gross profit", value: Number(waterfall.gross_profit), kind: "total", color: "var(--chart-1)" },
    { label: "Courier", value: -Number(waterfall.courier_charges), kind: "delta", color: "var(--color-amber)" },
    { label: "GPay", value: -Number(waterfall.gpay_charges), kind: "delta", color: "var(--color-amber)" },
    { label: "After charges", value: Number(waterfall.profit_after_charges), kind: "total", color: "var(--chart-2)" },
  ];
  let running = 0;
  const data = steps.map((step) => {
    let base: number;
    let amount: number;
    if (step.kind === "total") {
      base = Math.min(0, step.value);
      amount = Math.abs(step.value);
      running = step.value;
    } else {
      const after = running + step.value;
      base = Math.min(running, after);
      amount = Math.abs(step.value);
      running = after;
    }
    return { ...step, base, amount };
  });

  return (
    <ChartFrame
      headline={`Profit waterfall: ${formatCurrency(waterfall.gross_profit)} gross profit and ${formatCurrency(waterfall.profit_after_charges)} after courier and GPay charges`}
      caption="Implied cost of goods is product revenue minus recorded Total Profit; full overheads are not available"
      excludedCount={waterfall.excluded_bill_count}
      height={340}
    >
      <BarChart data={data} margin={{ top: 12, right: 18, bottom: 8, left: 0 }}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="label" interval={0} angle={-16} textAnchor="end" height={68} />
        <YAxis tickFormatter={(value: number) => formatCurrency(value)} width={92} />
        <ChartTooltip
          formatter={(_value, name, item) => {
            if (name === "Invisible base") return null;
            const step = item.payload as WaterfallStep & { amount: number };
            return [formatCurrency(step.kind === "delta" ? -step.amount : step.amount), step.label];
          }}
        />
        <ChartBar dataKey="base" name="Invisible base" stackId="waterfall" fill="transparent" tooltipType="none" />
        <ChartBar dataKey="amount" name="Amount" stackId="waterfall" radius={[4, 4, 0, 0]}>
          {data.map((step) => <Cell key={step.label} fill={step.color} />)}
        </ChartBar>
      </BarChart>
    </ChartFrame>
  );
}

export function ProfitMarginTrendChart({ trend }: { trend: ProfitabilityMarginTrend }) {
  const data = trend.series.map((row) => ({
    ...row,
    product_revenue: Number(row.product_revenue),
    gross_profit: Number(row.gross_profit),
    margin_percent: row.margin_percent === null ? null : Number(row.margin_percent),
    profit_after_charges: Number(row.profit_after_charges),
  }));
  const revenue = data.reduce((sum, row) => sum + row.product_revenue, 0);
  const profit = data.reduce((sum, row) => sum + row.gross_profit, 0);
  const margin = revenue ? (profit / revenue) * 100 : null;

  return (
    <ChartFrame
      headline={`Margin trend is ${margin === null ? "unavailable" : `${margin.toFixed(2)}%`} across ${formatCount(data.length)} periods`}
      caption="Recorded product revenue and gross margin; gross profit uses Bills.Total Profit"
      excludedCount={trend.excluded_bill_count}
      height={320}
    >
      <ComposedChart data={data} margin={{ top: 12, right: 18, bottom: 8, left: 0 }}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="period_start" tickFormatter={dateLabel} minTickGap={28} />
        <YAxis yAxisId="money" tickFormatter={(value: number) => formatCurrency(value)} width={92} />
        <YAxis yAxisId="percent" orientation="right" unit="%" domain={["auto", "auto"]} />
        <ChartTooltip
          labelFormatter={(label) => dateLabel(String(label))}
          formatter={(value, name) => name === "Gross margin"
            ? [`${Number(value).toFixed(2)}%`, name]
            : [formatCurrency(Number(value)), name]}
        />
        <Legend />
        <ChartBar yAxisId="money" dataKey="product_revenue" name="Product revenue" fill="var(--chart-5)" radius={[4, 4, 0, 0]} />
        <ChartLine yAxisId="money" type="monotone" dataKey="gross_profit" name="Gross profit" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
        <ChartLine yAxisId="percent" type="monotone" dataKey="margin_percent" name="Gross margin" stroke="var(--color-amber)" strokeWidth={2} dot={false} connectNulls={false} />
      </ComposedChart>
    </ChartFrame>
  );
}

export function DiscountLeakageChart({ leakage }: { leakage: ProfitabilityDiscountLeakage }) {
  const rows = leakage.products.slice(0, 8).map((row) => ({
    ...row,
    name: formatItemShade(row.item, row.shade),
    expected_revenue: Number(row.expected_revenue),
    sold_revenue: Number(row.sold_revenue),
  }));
  const chartExclusions = leakage.excluded_line_count + Math.max(0, leakage.products.length - rows.length);

  return (
    <ChartFrame
      headline={`Discount leakage totals ${formatCurrency(leakage.discount_leakage)} against current list prices`}
      caption="Top products by recorded discount; current Profit sheet prices are comparison references, not historical repricing"
      excludedCount={chartExclusions}
      height={340}
    >
      <BarChart data={rows} layout="vertical" margin={{ top: 12, right: 18, bottom: 8, left: 0 }}>
        <CartesianGrid stroke="var(--border-subtle)" horizontal={false} />
        <XAxis type="number" tickFormatter={(value: number) => formatCurrency(value)} />
        <YAxis type="category" dataKey="name" width={170} />
        <ChartTooltip formatter={(value, name) => [formatCurrency(Number(value)), name]} />
        <Legend />
        <ChartBar dataKey="expected_revenue" name="List value" fill="var(--chart-3)" radius={[0, 4, 4, 0]} />
        <ChartBar dataKey="sold_revenue" name="Sold value" fill="var(--chart-1)" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ChartFrame>
  );
}
