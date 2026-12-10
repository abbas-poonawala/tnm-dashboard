import type { DateRangeQuery } from "../services/api";

export function localIsoDate(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function shiftDate(value: string, days: number): string {
  const [year, month, day] = value.split("-").map(Number);
  return localIsoDate(new Date(year, month - 1, day + days));
}

export function getPreviousRange(
  range: { start_date?: string; end_date?: string }
): DateRangeQuery | null {
  if (!range.start_date || !range.end_date) return null;
  const [startYear, startMonth, startDay] = range.start_date.split("-").map(Number);
  const [endYear, endMonth, endDay] = range.end_date.split("-").map(Number);
  const start = new Date(startYear, startMonth - 1, startDay);
  const end = new Date(endYear, endMonth - 1, endDay);
  const length = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const previousEnd = new Date(start);
  previousEnd.setDate(previousEnd.getDate() - 1);
  const previousStart = new Date(previousEnd);
  previousStart.setDate(previousStart.getDate() - length + 1);
  return {
    start_date: localIsoDate(previousStart),
    end_date: localIsoDate(previousEnd),
  };
}

export function getMonthToDateRanges(
  now: Date = new Date()
): {
  current: Required<DateRangeQuery>;
  previous: Required<DateRangeQuery>;
} {
  const currentStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const currentEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const previousStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  const comparableDay = Math.min(now.getDate(), previousMonthEnd.getDate());
  const previousEnd = new Date(
    previousStart.getFullYear(),
    previousStart.getMonth(),
    comparableDay
  );
  return {
    current: {
      start_date: localIsoDate(currentStart),
      end_date: localIsoDate(currentEnd),
    },
    previous: {
      start_date: localIsoDate(previousStart),
      end_date: localIsoDate(previousEnd),
    },
  };
}

export function getRangeForDays(
  days: number | null,
  now: Date = new Date()
): DateRangeQuery {
  if (days === null) return {};
  const end = now;
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  start.setDate(start.getDate() - days + 1);
  return {
    start_date: localIsoDate(start),
    end_date: localIsoDate(end),
  };
}

export function getRangeForMonth(
  month: number,
  now: Date = new Date()
): Required<DateRangeQuery> {
  const year = now.getFullYear();
  return {
    start_date: localIsoDate(new Date(year, month - 1, 1)),
    end_date: localIsoDate(new Date(year, month, 0)),
  };
}

export function formatDateLabel(
  value: string,
  year: "2-digit" | "numeric" = "2-digit"
): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year,
  });
}

export function formatFullDate(value: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "full",
  }).format(new Date(`${value}T00:00:00`));
}

export function dateLabel(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return `${day}/${month}`;
}
