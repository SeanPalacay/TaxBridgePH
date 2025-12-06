"use client";

import * as React from "react";
import { useDropzone } from "react-dropzone";
import Papa from "papaparse";
import { BirInvoiceSchema } from "@repo/shared";
import { Button } from "@/components/ui/button";
import { ProcessingMonitor } from "@/components/processing-monitor";
import { ResultsScreen } from "@/components/results-screen";
import { createClient } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import {
  usePostUploadCsv,
  usePostUploadProcessCsv,
  usePostUploadRetryErrors,
} from "@/api/generated/upload/upload";
import type { UploadJob } from "@/api/generated/taxBridgePHAPI.schemas";

type UploadState = "idle" | "uploading" | "processing" | "completed" | "error";

export default function BulkUploadPage() {
  const [uploadState, setUploadState] = React.useState<UploadState>("idle");
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [file, setFile] = React.useState<File | null>(null);
  const [validationErrors, setValidationErrors] = React.useState<string[]>([]);
  const [jobId, setJobId] = React.useState<string | null>(null);
  const [completedJob, setCompletedJob] = React.useState<UploadJob | null>(null);
  const queryClient = useQueryClient();
  const uploadCsvMutation = usePostUploadCsv();
  const processCsvMutation = usePostUploadProcessCsv();
  const retryErrorsMutation = usePostUploadRetryErrors();

  const onDrop = React.useCallback(async (acceptedFiles: File[]) => {
    const csvFile = acceptedFiles[0];
    if (!csvFile) return;

    setFile(csvFile);
    setValidationErrors([]);
    setUploadState("idle");

    // Validate CSV headers using Papa Parse
    Papa.parse(csvFile, {
      header: true,
      preview: 1,
      complete: (results) => {
        const headers = results.meta.fields || [];
        const requiredFields = ["invoiceNumber", "issueDate", "sellerTin", "buyerTin", "items", "totalAmount"];

        const missingFields = requiredFields.filter((field) => !headers.includes(field));
        if (missingFields.length > 0) {
          setValidationErrors([
            `Missing required columns: ${missingFields.join(", ")}`,
          ]);
          return;
        }

        // Headers are valid, proceed with upload
        handleUpload(csvFile);
      },
      error: (error) => {
        setValidationErrors([`CSV parsing error: ${error.message}`]);
      },
    });
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "text/csv": [".csv"],
    },
    maxFiles: 1,
  });

  const handleUpload = async (fileToUpload: File) => {
    setUploadState("uploading");
    setUploadProgress(0);

    try {
      // Get Supabase client
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      if (!supabaseUrl || !supabaseAnonKey) {
        throw new Error("Supabase not configured");
      }

      const supabase = createClient(supabaseUrl, supabaseAnonKey);
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        throw new Error("Not authenticated");
      }

      // Request fileKey for upload using generated hook
      const { fileKey } = await uploadCsvMutation.mutateAsync({
        data: {
          fileName: fileToUpload.name,
          fileSize: fileToUpload.size,
          contentType: "text/csv",
        },
      });

      // Upload file directly to Supabase Storage with progress
      const xhr = new XMLHttpRequest();

      await new Promise<void>((resolve, reject) => {
        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) {
            const percentComplete = (e.loaded / e.total) * 100;
            setUploadProgress(percentComplete);
          }
        });

        xhr.addEventListener("load", () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            reject(new Error(`Upload failed: ${xhr.statusText}`));
          }
        });

        xhr.addEventListener("error", () => {
          reject(new Error("Upload failed"));
        });

        xhr.open("PUT", uploadUrl);
        xhr.setRequestHeader("Content-Type", "text/csv");
        xhr.send(fileToUpload);
      });

      // Trigger processing using generated hook
      const { jobId: newJobId } = await processCsvMutation.mutateAsync({
        data: { fileKey },
      });
      setJobId(newJobId);
      setUploadState("processing");

      // Store jobId in React Query cache for persistence
      queryClient.setQueryData(["currentJobId"], newJobId);
    } catch (error) {
      setValidationErrors([error instanceof Error ? error.message : "Upload failed"]);
      setUploadState("error");
    }
  };

  const handleRetry = async () => {
    if (!completedJob) return;

    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const { data: { session } } = await supabase.auth.getSession();

      // Retry errors using generated hook
      const { jobId: newJobId } = await retryErrorsMutation.mutateAsync({
        data: { jobId: completedJob.id },
      });
      setJobId(newJobId);
      setUploadState("processing");
      setCompletedJob(null);
    } catch (error) {
      setValidationErrors([error instanceof Error ? error.message : "Retry failed"]);
    }
  };

  // Restore jobId from cache on mount
  React.useEffect(() => {
    const cachedJobId = queryClient.getQueryData<string>(["currentJobId"]);
    if (cachedJobId && !jobId) {
      setJobId(cachedJobId);
      setUploadState("processing");
    }
  }, []);

  const downloadTemplate = React.useCallback(() => {
    const headers = [
      "invoiceNumber",
      "issueDate",
      "sellerTin",
      "sellerName",
      "buyerTin",
      "buyerName",
      "totalAmount",
      "vatAmount",
      "netAmount",
      "taxCode",
      "branchCode",
      "items"
    ];
    
    const sampleRows = [
      [
        "INV-2024-001",
        "2024-12-01",
        "123-456-789-00000",
        "Seller Corp Inc.",
        "234-567-890-00000",
        "Buyer Inc.",
        "1000.00",
        "120.00",
        "880.00",
        "V01",
        "000",
        '[{"description":"Product A","quantity":1,"unitPrice":"1000.00","taxCode":"V01"}]'
      ],
      [
        "INV-2024-002",
        "2024-12-02",
        "123-456-789-00000",
        "Seller Corp Inc.",
        "345-678-901-00000",
        "Customer LLC",
        "2500.00",
        "300.00",
        "2200.00",
        "V01",
        "000",
        '[{"description":"Service B","quantity":2,"unitPrice":"1250.00","taxCode":"V01"}]'
      ],
      [
        "INV-2024-003",
        "2024-12-03",
        "123-456-789-00000",
        "Seller Corp Inc.",
        "456-789-012-00000",
        "Client Co.",
        "500.00",
        "0.00",
        "500.00",
        "E01",
        "000",
        '[{"description":"Exempt Item","quantity":1,"unitPrice":"500.00","taxCode":"E01"}]'
      ],
    ];

    const csv = [
      headers.join(","),
      ...sampleRows.map(row => row.map(cell => `"${cell}"`).join(","))
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "invoice_template.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <h1 className="text-3xl font-bold mb-6">Bulk Invoice Upload</h1>

      {uploadState === "idle" && (
        <div className="space-y-4">
          <div
            {...getRootProps()}
            className={`border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors ${
              isDragActive
                ? "border-blue-500 bg-blue-50"
                : "border-gray-300 hover:border-gray-400"
            }`}
          >
            <input {...getInputProps()} />
            <div className="space-y-4">
              <div className="text-4xl">📄</div>
              <div>
                <p className="text-lg font-medium">
                  {isDragActive ? "Drop CSV file here" : "Drag & drop CSV file here"}
                </p>
                <p className="text-sm text-gray-500 mt-2">or click to select</p>
              </div>
              <div className="text-xs text-gray-400">
                Required columns: invoiceNumber, issueDate, sellerTin, sellerName, buyerTin, buyerName, totalAmount, vatAmount, netAmount, taxCode, branchCode, items
              </div>
            </div>
          </div>
          <div className="text-center">
            <Button
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                downloadTemplate();
              }}
            >
              <Download className="h-4 w-4 mr-2" />
              Download Template
            </Button>
          </div>
        </div>
      )}

      {uploadState === "uploading" && (
        <div className="p-6 bg-white rounded-lg shadow border">
          <h3 className="text-lg font-semibold mb-4">Uploading...</h3>
          <div className="w-full bg-gray-200 rounded-full h-2.5">
            <div
              className="bg-blue-600 h-2.5 rounded-full transition-all"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
          <div className="text-sm text-gray-600 mt-2">{Math.round(uploadProgress)}%</div>
        </div>
      )}

      {uploadState === "processing" && jobId && (
        <ProcessingMonitor
          jobId={jobId}
          onComplete={(job) => {
            setCompletedJob(job);
            setUploadState("completed");
          }}
          onError={(error) => {
            setValidationErrors([error instanceof Error ? error.message : "Processing failed"]);
            setUploadState("error");
          }}
        />
      )}

      {uploadState === "completed" && completedJob && (
        <ResultsScreen job={completedJob} onRetry={handleRetry} />
      )}

      {validationErrors.length > 0 && (
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
          <h4 className="font-semibold text-red-800 mb-2">Errors</h4>
          <ul className="list-disc list-inside text-sm text-red-700">
            {validationErrors.map((error, idx) => (
              <li key={idx}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      {(uploadState === "error" || uploadState === "completed") && (
        <div className="mt-4">
          <Button onClick={() => {
            setUploadState("idle");
            setFile(null);
            setJobId(null);
            setCompletedJob(null);
            setValidationErrors([]);
            queryClient.removeQueries({ queryKey: ["currentJobId"] });
          }}>
            Upload Another File
          </Button>
        </div>
      )}
    </div>
  );
}

