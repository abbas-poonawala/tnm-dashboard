
import "./MetricCard.css";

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
            {trend}
          </span>
        )}
      </div>

      <p className="metric-value">{value}</p>

      {detail && <p className="metric-detail">{detail}</p>}
    </article>
  );
}
