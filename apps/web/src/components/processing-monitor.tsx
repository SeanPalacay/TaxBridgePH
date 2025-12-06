"use client";

import * as React from "react";
import { useGetUploadJobsId } from "@/api/generated/upload/upload";
import type { UploadJob } from "@/api/generated/taxBridgePHAPI.schemas";

interface ProcessingMonitorProps {
  jobId: string;
  onComplete: (job: UploadJob) => void;
  onError: (error: unknown) => void;
}

export function ProcessingMonitor({ jobId, onComplete, onError }: ProcessingMonitorProps) {
  const [startTime] = React.useState(Date.now());

  const { data: job, error } = useGetUploadJobsId(
    {
      id: jobId,
    },
    {
      query: {
        refetchInterval: (query) => {
          const data = query.state.data as UploadJob | undefined;
          if (data?.status === "COMPLETED" || data?.status === "FAILED") {
            return false; // Stop polling
          }
          return 2000; // Poll every 2 seconds
        },
      },
    },
  );

  React.useEffect(() => {
    if (job?.status === "COMPLETED") {
      onComplete(job);
    } else if (job?.status === "FAILED" || error) {
      onError(error || new Error("Job failed"));
    }
  }, [job?.status, error, onComplete, onError]);

  if (!job) {
    return (
      <div className="p-4 bg-gray-50 rounded-lg">
        <div className="text-sm text-gray-600">Loading job status...</div>
      </div>
    );
  }

  const totalRows = parseInt(job.totalRows || "0", 10);
  const processedRows = parseInt(job.processedRows || "0", 10);
  const progress = totalRows > 0 ? (processedRows / totalRows) * 100 : 0;

  // Calculate estimated time remaining and processing speed
  const elapsed = (Date.now() - startTime) / 1000; // seconds
  const rowsPerSecond = processedRows > 0 && elapsed > 0 ? processedRows / elapsed : 0;
  const remainingRows = totalRows - processedRows;
  const estimatedSeconds = rowsPerSecond > 0 ? remainingRows / rowsPerSecond : 0;
  const estimatedMinutes = Math.floor(estimatedSeconds / 60);
  const estimatedSecondsRemainder = Math.floor(estimatedSeconds % 60);
  
  // Format ETA
  const formatETA = () => {
    if (estimatedMinutes > 0) {
      return `${estimatedMinutes}m ${estimatedSecondsRemainder}s`;
    }
    return `${estimatedSecondsRemainder}s`;
  };

  return (
    <div className="p-6 bg-white rounded-lg shadow border">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Processing CSV</h3>
        {job.status === "PROCESSING" && (
          <span className="text-xs text-gray-500">
            ~{Math.round(rowsPerSecond)} rows/second
          </span>
        )}
      </div>

      <div className="space-y-4">
        <div>
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600">Processing row {processedRows.toLocaleString()} of {totalRows.toLocaleString()}</span>
            <span className="font-medium">
              {Math.round(progress)}%
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2.5">
            <div
              className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
        </div>

        {job.status === "PROCESSING" && estimatedSeconds > 0 && (
          <div className="text-sm text-gray-600 bg-blue-50 p-3 rounded-lg">
            <span className="font-medium">Estimated time remaining: </span>
            {formatETA()}
          </div>
        )}

        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <div className="text-gray-600">Valid Rows</div>
            <div className="text-lg font-semibold text-green-600">{job.validRows || 0}</div>
          </div>
          <div>
            <div className="text-gray-600">Invalid Rows</div>
            <div className="text-lg font-semibold text-red-600">{job.invalidRows || 0}</div>
          </div>
          <div>
            <div className="text-gray-600">Inserted</div>
            <div className="text-lg font-semibold text-blue-600">{job.insertedCount || 0}</div>
          </div>
        </div>

        <div className="text-sm">
          <span className="text-gray-600">Status: </span>
          <span className={`font-medium ${
            job.status === "COMPLETED" ? "text-green-600" :
            job.status === "FAILED" ? "text-red-600" :
            job.status === "PROCESSING" ? "text-blue-600" :
            "text-yellow-600"
          }`}>
            {job.status}
          </span>
        </div>
      </div>
    </div>
  );
}



