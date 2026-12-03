
import type { ReactNode } from "react";
import "./SectionHeader.css";

type SectionHeaderProps = {
  title: string;
  description?: string;
  action?: ReactNode;
};

export default function SectionHeader({
  title,
  description,
  action,
}: SectionHeaderProps) {
  return (
    <div className="section-header">
      <div className="section-header-copy">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>

      {action && (
        <div className="section-header-action">
          {action}
        </div>
      )}
    </div>
  );
}
