import { useMemo, type ReactNode } from "react";
import { createTheme, ThemeProvider } from "@mui/material/styles";

import { useTheme } from "../context/ThemeContext";

const breakpoints = {
  values: { xs: 0, sm: 550, md: 750, lg: 1000, xl: 1440 },
};

const sharedTheme = {
  breakpoints,
  shape: { borderRadius: 9 },
  typography: {
    fontFamily: "var(--font-ui)",
    h3: { fontFamily: "var(--font-display)", fontWeight: 400 },
  },
};

const lightTheme = createTheme({
  ...sharedTheme,
  palette: {
    mode: "light",
    primary: { main: "#526B58" },
    background: { default: "#F6F4EF", paper: "#FFFFFF" },
    text: { primary: "#252923", secondary: "#656B62" },
    divider: "#E8E6DF",
  },
});

const darkTheme = createTheme({
  ...sharedTheme,
  palette: {
    mode: "dark",
    primary: { main: "#9AB5A0" },
    background: { default: "#171A17", paper: "#20251F" },
    text: { primary: "#F2F0E9", secondary: "#B7BDB2" },
    divider: "#343A33",
  },
});

export default function MuiThemeProvider({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useTheme();
  const theme = useMemo(
    () => (resolvedTheme === "dark" ? darkTheme : lightTheme),
    [resolvedTheme],
  );

  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
