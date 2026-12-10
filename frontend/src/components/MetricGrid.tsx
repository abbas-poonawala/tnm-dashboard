import { Children, type ReactNode } from "react";
import Grid from "@mui/material/Grid";

export default function MetricGrid({ children }: { children: ReactNode }) {
  return (
    <Grid className="metrics-grid" container spacing={1.75} sx={{ width: "100%", mb: 3.75 }}>
      {Children.map(children, (child) => (
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>{child}</Grid>
      ))}
    </Grid>
  );
}
