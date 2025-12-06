"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { customInstance } from "@/lib/axios";

interface ErrorInvoice {
  id: string;
  documentId: string | null;
  invoiceNumber: string;
  errorCode: string | null;
  errorMessage: string | null;
  birStatus: "ERROR" | "DUPLICATE";
  createdAt: string;
  issueDate: string;
}

interface BulkResignResult {
  count: number;
  total: number;
  results: Array<{ invoiceId: string; success: boolean; error?: string }>;
}

export default function RemediationPage() {
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [bulkProgress, setBulkProgress] = React.useState<{
    isOpen: boolean;
    progress: number;
    total: number;
    results?: BulkResignResult;
  }>({
    isOpen: false,
    progress: 0,
    total: 0,
  });

  // Fetch error invoices
  const { data: errorInvoices, isLoading } = useQuery<ErrorInvoice[]>({
    queryKey: ["invoices", "errors"],
    queryFn: async () => {
      return customInstance<ErrorInvoice[]>({
        url: "/invoices/errors",
        method: "GET",
      });
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Re-sign mutation
  const resignMutation = useMutation({
    mutationFn: async (invoiceId: string) => {
      return customInstance<{ invoiceId: string; newKeyId: string; keyRotated: boolean }>({
        url: `/invoices/${invoiceId}/resign`,
        method: "POST",
      });
    },
    onSuccess: (data) => {
      toast.success(`Invoice re-signed successfully${data.keyRotated ? " (key rotated during operation)" : ""}`);
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (error: any) => {
      toast.error(`Failed to re-sign: ${error.response?.data?.message || error.message}`);
    },
  });

  // Mark duplicate mutation
  const markDuplicateMutation = useMutation({
    mutationFn: async (invoiceId: string) => {
      return customInstance<{ invoiceId: string }>({
        url: `/invoices/${invoiceId}/mark-duplicate`,
        method: "POST",
      });
    },
    onSuccess: () => {
      toast.success("Invoice marked as duplicate");
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (error: any) => {
      toast.error(`Failed to mark duplicate: ${error.response?.data?.message || error.message}`);
    },
  });

  // Force retry mutation
  const forceRetryMutation = useMutation({
    mutationFn: async (invoiceId: string) => {
      return customInstance<{ invoiceId: string; jobId: string }>({
        url: `/invoices/${invoiceId}/force-retry`,
        method: "POST",
      });
    },
    onSuccess: (data) => {
      toast.success(`Invoice queued for retry (Job: ${data.jobId})`);
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (error: any) => {
      toast.error(`Failed to force retry: ${error.response?.data?.message || error.message}`);
    },
  });

  // Bulk re-sign mutation
  const bulkResignMutation = useMutation({
    mutationFn: async (invoiceIds: string[]) => {
      return customInstance<BulkResignResult>({
        url: "/invoices/bulk/resign",
        method: "POST",
        data: { invoiceIds },
      });
    },
    onSuccess: (data) => {
      setBulkProgress({
        isOpen: true,
        progress: data.count,
        total: data.total,
        results: data,
      });
      toast.success(`Re-signed ${data.count} of ${data.total} invoices`);
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      setSelectedIds(new Set());
    },
    onError: (error: any) => {
      toast.error(`Bulk re-sign failed: ${error.response?.data?.message || error.message}`);
      setBulkProgress({ isOpen: false, progress: 0, total: 0 });
    },
  });

  const handleSelectAll = (checked: boolean) => {
    if (checked && errorInvoices) {
      // Only select SYN002 errors for bulk re-sign
      const syn002Ids = errorInvoices
        .filter((inv) => inv.errorCode === "SYN002")
        .map((inv) => inv.id);
      setSelectedIds(new Set(syn002Ids));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelect = (invoiceId: string, checked: boolean) => {
    const newSelected = new Set(selectedIds);
    if (checked) {
      newSelected.add(invoiceId);
    } else {
      newSelected.delete(invoiceId);
    }
    setSelectedIds(newSelected);
  };

  const handleBulkResign = () => {
    if (selectedIds.size === 0) {
      toast.error("No invoices selected");
      return;
    }

    const syn002Only = Array.from(selectedIds).filter((id) => {
      const invoice = errorInvoices?.find((inv) => inv.id === id);
      return invoice?.errorCode === "SYN002";
    });

    if (syn002Only.length === 0) {
      toast.error("Only SYN002 errors can be bulk re-signed");
      return;
    }

    setBulkProgress({ isOpen: true, progress: 0, total: syn002Only.length });
    bulkResignMutation.mutate(syn002Only);
  };

  const getActionButton = (invoice: ErrorInvoice) => {
    if (invoice.errorCode === "SYN002") {
      return (
        <Button
          size="sm"
          variant="outline"
          onClick={() => resignMutation.mutate(invoice.id)}
          disabled={resignMutation.isPending}
        >
          {resignMutation.isPending ? "Re-signing..." : "Re-sign with Current Key"}
        </Button>
      );
    }
    if (invoice.errorCode === "SYN003") {
      return (
        <Button
          size="sm"
          variant="outline"
          onClick={() => markDuplicateMutation.mutate(invoice.id)}
          disabled={markDuplicateMutation.isPending}
        >
          {markDuplicateMutation.isPending ? "Marking..." : "Mark as Duplicate"}
        </Button>
      );
    }
    if (invoice.errorCode === "FRS001") {
      return (
        <Button
          size="sm"
          variant="outline"
          onClick={() => forceRetryMutation.mutate(invoice.id)}
          disabled={forceRetryMutation.isPending}
        >
          {forceRetryMutation.isPending ? "Retrying..." : "Force Retry"}
        </Button>
      );
    }
    return <span className="text-sm text-gray-500">No action available</span>;
  };

  const syn002Count = errorInvoices?.filter((inv) => inv.errorCode === "SYN002").length || 0;
  const allSyn002Selected = selectedIds.size > 0 && 
    Array.from(selectedIds).every((id) => {
      const inv = errorInvoices?.find((i) => i.id === id);
      return inv?.errorCode === "SYN002";
    });

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Error Remediation</h1>
          <p className="text-gray-600 mt-1">Manage invoices with BIR errors</p>
        </div>
        {syn002Count > 0 && selectedIds.size > 0 && (
          <Button
            onClick={handleBulkResign}
            disabled={bulkResignMutation.isPending}
            variant="default"
          >
            {bulkResignMutation.isPending
              ? "Re-signing..."
              : `Bulk Re-sign (${selectedIds.size})`}
          </Button>
        )}
      </div>

      {/* Bulk Progress Modal */}
      {bulkProgress.isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <h2 className="text-xl font-bold mb-4">Bulk Re-sign Progress</h2>
            {bulkProgress.results ? (
              <div className="space-y-4">
                <div>
                  <p className="text-sm text-gray-600">
                    Completed: {bulkProgress.results.count} of {bulkProgress.results.total}
                  </p>
                  <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all"
                      style={{
                        width: `${(bulkProgress.results.count / bulkProgress.results.total) * 100}%`,
                      }}
                    />
                  </div>
                </div>
                {bulkProgress.results.results.some((r) => !r.success) && (
                  <div className="mt-4">
                    <p className="text-sm font-semibold text-red-600">Failures:</p>
                    <ul className="text-sm text-gray-600 mt-2 space-y-1">
                      {bulkProgress.results.results
                        .filter((r) => !r.success)
                        .map((r) => (
                          <li key={r.invoiceId}>
                            Invoice {r.invoiceId}: {r.error}
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
                <Button
                  onClick={() => setBulkProgress({ isOpen: false, progress: 0, total: 0 })}
                  className="w-full"
                >
                  Close
                </Button>
              </div>
            ) : (
              <div>
                <p className="text-sm text-gray-600">Processing...</p>
                <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                  <div className="bg-blue-600 h-2 rounded-full animate-pulse" style={{ width: "50%" }} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Error Inbox Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-6 py-4 border-b flex items-center justify-between">
          <h2 className="text-lg font-semibold">Error Inbox</h2>
          {errorInvoices && errorInvoices.length > 0 && (
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={allSyn002Selected && selectedIds.size === syn002Count}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  className="rounded"
                />
                Select All SYN002 ({syn002Count})
              </label>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-gray-500">Loading error invoices...</div>
        ) : errorInvoices && errorInvoices.length > 0 ? (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase w-12">
                  <input
                    type="checkbox"
                    checked={allSyn002Selected && selectedIds.size === syn002Count}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="rounded"
                  />
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Document ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Invoice #
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Error Code
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Error Message
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Created
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {errorInvoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {invoice.errorCode === "SYN002" && (
                      <input
                        type="checkbox"
                        checked={selectedIds.has(invoice.id)}
                        onChange={(e) => handleSelect(invoice.id, e.target.checked)}
                        className="rounded"
                      />
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-mono">
                    {invoice.documentId || "-"}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-mono">
                    {invoice.invoiceNumber}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <Badge
                      variant={
                        invoice.errorCode === "SYN002"
                          ? "warning"
                          : invoice.errorCode === "SYN003"
                            ? "error"
                            : "default"
                      }
                    >
                      {invoice.errorCode || "UNKNOWN"}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600 max-w-md truncate">
                    {invoice.errorMessage || "-"}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {new Date(invoice.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {getActionButton(invoice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-8 text-center text-gray-500">
            No error invoices found. All invoices are in good standing.
          </div>
        )}
      </div>
    </div>
  );
}



