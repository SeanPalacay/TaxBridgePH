"use client";

import * as React from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { Button } from "./ui/button";
import type { UploadJob } from "@/api/generated/taxBridgePHAPI.schemas";

interface ResultsScreenProps {
  job: UploadJob;
  onRetry: () => void;
}

export function ResultsScreen({ job, onRetry }: ResultsScreenProps) {
  const validCount = parseInt(job.validRows || "0", 10);
  const errorCount = parseInt(job.invalidRows || "0", 10);
  const insertedCount = parseInt(job.insertedCount || "0", 10);

  const downloadErrorReport = React.useCallback(() => {
    if (!job.errors || job.errors.length === 0) {
      return;
    }

    // Build CSV headers
    const headers = [
      "Row Number",
      "Error Message",
      "Validation Field",
      "Original Data"
    ];

    // Build CSV rows
    const rows = job.errors.map((error: any) => {
      const rowData = error.originalData || {};
      const originalDataStr = Object.entries(rowData)
        .map(([key, value]) => `${key}: ${value}`)
        .join("; ");

      return [
        error.row?.toString() || "",
        error.error || error.message || "",
        error.field || "",
        `"${originalDataStr}"`
      ];
    });

    // Combine headers and rows
    const csv = [
      headers.join(","),
      ...rows.map(row => row.join(","))
    ].join("\n");

    // Create and download file
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    
    // Generate filename with timestamp
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);
    a.download = `error_report_${timestamp}.csv`;
    
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [job.errors]);

  return (
    <div className="p-6 bg-white rounded-lg shadow border">
      <h3 className="text-2xl font-bold mb-6">Processing Complete</h3>

      <div className="grid grid-cols-2 gap-6 mb-6">
        <div className="p-4 bg-green-50 rounded-lg border border-green-200">
          <div className="text-sm text-green-700 mb-1">Successfully Processed</div>
          <div className="text-3xl font-bold text-green-600">{validCount}</div>
          {insertedCount > 0 && (
            <Link href="/invoices" className="text-sm text-green-700 underline mt-2 inline-block">
              View Invoices →
            </Link>
          )}
        </div>

        <div className="p-4 bg-red-50 rounded-lg border border-red-200">
          <div className="text-sm text-red-700 mb-1">Errors</div>
          <div className="text-3xl font-bold text-red-600">{errorCount}</div>
          {errorCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={downloadErrorReport}
              className="mt-2 text-red-700 border-red-300 hover:bg-red-100"
            >
              <Download className="h-3 w-3 mr-1" />
              Download Error Report
            </Button>
          )}
          {job.errorReportUrl && (
            <a
              href={job.errorReportUrl}
              download
              className="text-sm text-red-700 underline mt-2 inline-block block"
            >
              Download Server Report →
            </a>
          )}
        </div>
      </div>

      {errorCount > 0 && (
        <div className="mt-6 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
          <div className="text-sm text-yellow-800 mb-2">
            {errorCount} row{errorCount !== 1 ? "s" : ""} failed validation. You can retry processing only the failed rows.
          </div>
          <Button onClick={onRetry} variant="outline" size="sm">
            Retry Failed Rows
          </Button>
        </div>
      )}

      {job.errors && job.errors.length > 0 && (
        <div className="mt-6">
          <h4 className="font-semibold mb-2">Error Details</h4>
          <div className="max-h-64 overflow-y-auto space-y-2">
            {job.errors.slice(0, 10).map((error, idx) => (
              <div key={idx} className="text-sm p-2 bg-gray-50 rounded">
                <span className="font-mono text-gray-600">Row {error.row}:</span>{" "}
                <span className="text-red-600">{error.error}</span>
              </div>
            ))}
            {job.errors.length > 10 && (
              <div className="text-sm text-gray-500">
                ... and {job.errors.length - 10} more errors. Download the full report for details.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

