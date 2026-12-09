import { Download } from "lucide-react";
import { useState } from "react";
import { downloadCsvFile } from "../services/api/client";
import { downloadCsv, type CsvColumn } from "../lib/csv";
import { Button } from "./ui/button";

type CsvExportButtonProps = {
  filename: string;
  columns: CsvColumn[];
  rows: unknown[];
  exportPath?: string;
  disabled?: boolean;
  label?: string;
};

export default function CsvExportButton({
  filename,
  columns,
  rows,
  exportPath,
  disabled = false,
  label = "Export CSV",
}: CsvExportButtonProps) {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const empty = !exportPath && rows.length === 0;

  async function handleExport() {
    setExporting(true);
    setError(null);
    try {
      if (exportPath) {
        await downloadCsvFile(exportPath, filename);
      } else {
        downloadCsv(filename, columns, rows);
      }
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="csv-export-control">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void handleExport()}
        disabled={disabled || empty || exporting}
        title={exportPath ? "Export all matching rows" : "Export all loaded rows"}
      >
        <Download aria-hidden="true" />
        {exporting ? "Exporting..." : label}
      </Button>
      {error && <span className="csv-export-error" role="alert">{error}</span>}
    </div>
  );
}
