import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import ChartFrame from "./ChartFrame";
import { dateLabel } from "../../lib/dates";
import { formatCount, formatCurrency } from "../../lib/format";
import type {
  CustomerActivityPoint,
  CustomerConcentrationPoint,
  CustomerHistogramBand,
  CustomerRfmPoint,
} from "../../services/api";

export function ActiveCustomersChart({ rows }: { rows: CustomerActivityPoint[] }) {
  const total = rows.reduce((sum, row) => sum + row.active_customers, 0);
  return (
    <ChartFrame
      headline={`Active customer chart with ${formatCount(total)} customer-period observations`}
      caption="Distinct customers with at least one valid bill in each period"
      excludedCount={0}
      height={300}
    >
      <LineChart data={rows} margin={{ right: 18 }}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="period_start" tickFormatter={dateLabel} minTickGap={28} />
        <YAxis allowDecimals={false} />
        <Tooltip labelFormatter={(label) => String(label)} />
        <Line
          type="monotone"
          dataKey="active_customers"
          name="Active customers"
          stroke="var(--chart-1)"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ChartFrame>
  );
}

export function NewReturningChart({ rows }: { rows: CustomerActivityPoint[] }) {
  const data = rows.map((row) => ({
    ...row,
    new_percent: row.active_customers ? (row.new_customers / row.active_customers) * 100 : 0,
    returning_percent: row.active_customers ? (row.returning_customers / row.active_customers) * 100 : 0,
  }));
  return (
    <ChartFrame
      headline={`New versus returning customer mix across ${formatCount(rows.length)} periods`}
      caption="Share of active customers; unclassified first visits remain outside both series"
      excludedCount={0}
      height={300}
    >
      <BarChart data={data} margin={{ right: 18 }}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="period_start" tickFormatter={dateLabel} minTickGap={28} />
        <YAxis domain={[0, 100]} unit="%" />
        <Tooltip
          formatter={(value, name) => [`${Number(value).toFixed(1)}%`, name]}
          labelFormatter={(label) => String(label)}
        />
        <Legend />
        <Bar dataKey="new_percent" name="New" stackId="customers" fill="var(--chart-1)" />
        <Bar
          dataKey="returning_percent"
          name="Returning"
          stackId="customers"
          fill="var(--chart-3)"
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ChartFrame>
  );
}

function HistogramChart({
  rows,
  kind,
  excludedCount,
}: {
  rows: CustomerHistogramBand[];
  kind: "frequency" | "clv";
  excludedCount: number;
}) {
  const total = rows.reduce((sum, row) => sum + row.customers, 0);
  const isFrequency = kind === "frequency";
  return (
    <ChartFrame
      headline={`${isFrequency ? "Purchase frequency" : "Customer value"} distribution covering ${formatCount(total)} customers`}
      caption={isFrequency ? "Distinct bills per active customer in the selected range" : "Recorded collected bill value to date; a proxy, not a forecast"}
      excludedCount={excludedCount}
      height={280}
    >
      <BarChart data={rows} margin={{ right: 18 }}>
        <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="label" interval={0} angle={-18} textAnchor="end" height={66} />
        <YAxis allowDecimals={false} />
        <Tooltip formatter={(value) => [formatCount(Number(value)), "Customers"]} />
        <Bar dataKey="customers" name="Customers" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartFrame>
  );
}

export function FrequencyChart({ rows }: { rows: CustomerHistogramBand[] }) {
  return <HistogramChart rows={rows} kind="frequency" excludedCount={0} />;
}

export function ClvChart({ rows, excludedCount }: { rows: CustomerHistogramBand[]; excludedCount: number }) {
  return <HistogramChart rows={rows} kind="clv" excludedCount={excludedCount} />;
}

export function RfmScatterChart({ rows, excludedCount }: { rows: CustomerRfmPoint[]; excludedCount: number }) {
  const data = rows.map((row) => ({ ...row, monetary: Number(row.monetary) }));
  return (
    <ChartFrame
      headline={`RFM scatter plot for ${formatCount(rows.length)} customers with complete selected-period totals`}
      caption="Recency in days versus bill frequency; bubble size represents recorded spend"
      excludedCount={excludedCount}
      height={340}
    >
      <ScatterChart margin={{ top: 12, right: 18, bottom: 8, left: 0 }}>
        <CartesianGrid stroke="var(--border-subtle)" />
        <XAxis
          type="number"
          dataKey="recency_days"
          name="Recency"
          unit=" days"
          allowDecimals={false}
        />
        <YAxis type="number" dataKey="frequency" name="Frequency" allowDecimals={false} />
        <ZAxis type="number" dataKey="monetary" range={[50, 450]} name="Spend" />
        <Tooltip
          cursor={{ strokeDasharray: "3 3" }}
          formatter={(value, name) => {
            if (name === "Spend") return formatCurrency(Number(value));
            if (name === "Recency") return `${formatCount(Number(value))} days`;
            return formatCount(Number(value));
          }}
          labelFormatter={(_label, payload) => payload[0]?.payload?.customer_id ?? "Customer"}
        />
        <Scatter data={data} name="Customers" fill="var(--chart-1)" fillOpacity={0.72} />
      </ScatterChart>
    </ChartFrame>
  );
}

export function ConcentrationChart({ rows, excludedCount }: { rows: CustomerConcentrationPoint[]; excludedCount: number }) {
  const data = rows.map((row) => ({
    customer_share: Number(row.customer_share),
    revenue_share: Number(row.revenue_share),
    equality: Number(row.customer_share),
  }));
  return (
    <ChartFrame
      headline={`Revenue concentration curve for ${formatCount(Math.max(0, rows.length - 1))} customers`}
      caption="Cumulative customer share versus cumulative recorded revenue share"
      excludedCount={excludedCount}
      height={340}
    >
      <LineChart data={data} margin={{ top: 12, right: 18, bottom: 8, left: 0 }}>
        <CartesianGrid stroke="var(--border-subtle)" />
        <XAxis
          type="number"
          dataKey="customer_share"
          name="Customers"
          unit="%"
          domain={[0, 100]}
        />
        <YAxis type="number" dataKey="revenue_share" name="Revenue" unit="%" domain={[0, 100]} />
        <Tooltip
          formatter={(value, name) => [`${Number(value).toFixed(2)}%`, name]}
          labelFormatter={(label) => `${Number(label).toFixed(1)}% of customers`}
        />
        <Legend />
        <Line
          type="linear"
          dataKey="equality"
          name="Equal distribution"
          stroke="var(--color-amber)"
          strokeDasharray="5 5"
          dot={false}
        />
        <Line
          type="linear"
          dataKey="revenue_share"
          name="Revenue share"
          stroke="var(--chart-1)"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ChartFrame>
  );
}
