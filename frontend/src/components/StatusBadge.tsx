
import "./StatusBadge.css";

type StatusType =
  | "healthy"
  | "low"
  | "critical"
  | "pending"
  | "inactive";

type StatusBadgeProps = {
  status: StatusType;
  label?: string;
};

const defaultLabels: Record<StatusType, string> = {
  healthy: "Healthy",
  low: "Low",
  critical: "Critical",
  pending: "Pending",
  inactive: "Inactive",
};

export default function StatusBadge({
  status,
  label,
}: StatusBadgeProps) {
  return (
    <span className={`status-badge status-${status}`}>
      <span className="status-badge-dot" aria-hidden="true" />
      {label ?? defaultLabels[status]}
    </span>
  );
}
