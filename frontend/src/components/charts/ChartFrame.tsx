import type { ReactNode } from "react";
import { ResponsiveContainer } from "recharts";

type ChartFrameProps = {
  headline: string;
  caption?: string;
  excludedCount: number;
  height?: number;
  children: ReactNode;
};

export default function ChartFrame({
  headline,
  caption,
  excludedCount,
  height = 280,
  children,
}: ChartFrameProps) {
  const exclusionLabel = `${excludedCount} ${
    excludedCount === 1 ? "row" : "rows"
  } excluded`;
  const accessibleLabel = `${headline}${headline.endsWith(".") ? "" : "."} ${exclusionLabel}.`;

  return (
    <figure
      className="chart-card"
      role="img"
      aria-label={accessibleLabel}
    >
      <div className="chart-card-plot" aria-hidden="true">
        <ResponsiveContainer width="100%" height={height}>
          {children}
        </ResponsiveContainer>
      </div>
      <figcaption className="chart-card-caption">
        <span>{caption ?? headline}</span>
        <span className="chart-card-exclusions">{exclusionLabel}</span>
      </figcaption>
    </figure>
  );
}
