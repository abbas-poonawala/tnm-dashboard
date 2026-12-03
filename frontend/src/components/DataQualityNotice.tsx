import { AlertTriangle } from "lucide-react";

type DataQualityNoticeProps = {
  title?: string;
  warnings: string[];
};

export default function DataQualityNotice({
  title = "Data quality notes",
  warnings,
}: DataQualityNoticeProps) {
  if (warnings.length === 0) return null;

  return (
    <aside className="data-warning" role="status">
      <div className="data-warning-heading">
        <AlertTriangle size={16} aria-hidden="true" />
        <strong>{title}</strong>
      </div>
      <ul>
        {warnings.map((warning, index) => (
          <li key={`${warning}-${index}`}>{warning}</li>
        ))}
      </ul>
    </aside>
  );
}
