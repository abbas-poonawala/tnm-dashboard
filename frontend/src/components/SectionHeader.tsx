
import type { ReactNode } from "react";
import Stack from "@mui/material/Stack";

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
    <Stack
      className="section-header"
      direction={{ xs: "column", md: "row" }}
      spacing={{ xs: 1.5, md: 2.5 }}
      useFlexGap
      sx={{
        alignItems: { xs: "stretch", md: "center" },
        justifyContent: "space-between",
        flexWrap: "wrap",
      }}
    >
      <div className="section-header-copy">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>

      {action && (
        <div className="section-header-action">
          {action}
        </div>
      )}
    </Stack>
  );
}
