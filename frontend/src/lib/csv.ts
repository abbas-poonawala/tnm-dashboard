export type CsvColumn = {
  key: PropertyKey;
  label: string;
};

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  let text: string;
  if (typeof value === "object") {
    text = JSON.stringify(value) ?? String(value);
  } else {
    text = String(value);
  }
  // Keep exported business text from becoming a spreadsheet formula.
  return /^[\s]*[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

export function createCsv(columns: CsvColumn[], rows: unknown[]): string {
  const escape = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const lines = [columns.map((column) => escape(column.label)).join(",")];
  for (const row of rows) {
    const record = row as Record<PropertyKey, unknown>;
    lines.push(columns.map((column) => escape(csvCell(record?.[column.key]))).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCsv(
  filename: string,
  columns: CsvColumn[],
  rows: unknown[],
): void {
  saveBlob(new Blob([createCsv(columns, rows)], { type: "text/csv;charset=utf-8" }), filename);
}
