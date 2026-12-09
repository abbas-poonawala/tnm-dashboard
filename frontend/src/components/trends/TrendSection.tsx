import type { ReactNode } from "react";
import SectionHeader from "../SectionHeader";

type TrendSectionProps = {
  title: string;
  description?: string;
  children: ReactNode;
};

export default function TrendSection({
  title,
  description,
  children,
}: TrendSectionProps) {
  return (
    <section className="overview-table-section">
      <SectionHeader title={title} description={description} />
      {children}
    </section>
  );
}
