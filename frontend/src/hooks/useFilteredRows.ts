import { useMemo, useState } from "react";

export type TopN = number | "all";

export function useFilteredRows<T extends { name: string }>(rows: T[]) {
  const [search, setSearch] = useState("");
  const [topN, setTopN] = useState<TopN>("all");

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matches = rows.filter(
      (row) => !query || row.name.toLowerCase().includes(query)
    );
    return topN === "all" ? matches : matches.slice(0, topN);
  }, [rows, search, topN]);

  return { filtered, search, setSearch, topN, setTopN };
}