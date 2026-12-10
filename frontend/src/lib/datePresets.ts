export const generalDatePresets = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last week" },
  { value: "30d", label: "Last month" },
  { value: "60d", label: "Last 60 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "365d", label: "Last year" },
  { value: "all", label: "All time" },
] as const;

export const monthDatePresets = [
  { value: "month-1", label: "January" },
  { value: "month-2", label: "February" },
  { value: "month-3", label: "March" },
  { value: "month-4", label: "April" },
  { value: "month-5", label: "May" },
  { value: "month-6", label: "June" },
  { value: "month-7", label: "July" },
  { value: "month-8", label: "August" },
  { value: "month-9", label: "September" },
  { value: "month-10", label: "October" },
  { value: "month-11", label: "November" },
  { value: "month-12", label: "December" },
] as const;

export type GeneralDatePreset = (typeof generalDatePresets)[number]["value"];
export type MonthDatePreset = (typeof monthDatePresets)[number]["value"];
export type AnalyticsDatePreset = GeneralDatePreset | MonthDatePreset;
