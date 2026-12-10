import type { ReactNode } from "react";
import Stack from "@mui/material/Stack";

export default function PageIntro({ children }: { children: ReactNode }) {
  return (
    <Stack
      className="page-intro"
      direction={{ xs: "column", sm: "row" }}
      spacing={2.5}
      useFlexGap
      sx={{ alignItems: "flex-start", justifyContent: "space-between" }}
    >
      {children}
    </Stack>
  );
}
