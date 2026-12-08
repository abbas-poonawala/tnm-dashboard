
import "./MetricCard.css";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

type MetricCardProps = {
  label: string;
  value: string | number;
  detail?: string;
  trend?: string;
  trendDirection?: "up" | "down" | "neutral";
};

export default function MetricCard({
  label,
  value,
  detail,
  trend,
  trendDirection = "neutral",
}: MetricCardProps) {
  return (
    <article className="metric-card">
      <div className="metric-card-top">
        <p className="metric-label">{label}</p>

        {trend && (
          <span className={`metric-trend ${trendDirection}`}>
            {trendDirection === "up" ? (
              <ArrowUpRight size={13} aria-hidden="true" />
            ) : trendDirection === "down" ? (
              <ArrowDownRight size={13} aria-hidden="true" />
            ) : (
              <Minus size={13} aria-hidden="true" />
            )}
            <span className="metric-trend-text">{trend}</span>
            {trend}
          </span>
        )}
      </div>

      <p className="metric-value">{value}</p>

      {detail && <p className="metric-detail">{detail}</p>}
    </article>
  );
}
