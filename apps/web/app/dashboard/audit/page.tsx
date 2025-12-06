"use client";

import * as React from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import ReactDiffViewer from "react-diff-viewer-continued";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { customInstance } from "@/lib/axios";

interface AuditLog {
  id: string;
  tenantId: string;
  invoiceId: string | null;
  action: string;
  details: Record<string, any> | null;
  oldState: Record<string, any> | null;
  newState: Record<string, any> | null;
  performedBy: string | null;
  actorEmail: string | null;
  createdAt: string;
}

interface ArchiveRequest {
  id: string;
  requestId: string;
  archiveKey: string;
  year: string;
  quarter: string | null;
  status: "REQUESTED" | "IN_PROGRESS" | "AVAILABLE" | "EXPIRED" | "FAILED";
  storageClass: string;
  restoreExpiry: string | null;
  downloadUrl: string | null;
  requestedAt: string;
  completedAt: string | null;
}

// API functions
async function getAuditLogs(filters: {
  action?: string;
  invoiceId?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: AuditLog[]; total: number; limit: number; offset: number }> {
  const params = new URLSearchParams();
  if (filters.action) params.append("action", filters.action);
  if (filters.invoiceId) params.append("invoiceId", filters.invoiceId);
  if (filters.dateFrom) params.append("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.append("dateTo", filters.dateTo);
  if (filters.page) params.append("page", filters.page.toString());
  if (filters.limit) params.append("limit", filters.limit.toString());

  return customInstance({
    url: `/audit-logs?${params.toString()}`,
    method: "GET",
  });
}

async function requestArchive(year: string, quarter?: string): Promise<{
  requestId: string;
  status: string;
  estimatedCompletion: string;
  estimatedHours: number;
  message: string;
}> {
  return customInstance({
    url: "/archive/request",
    method: "POST",
    data: { year, quarter },
  });
}

async function getArchiveStatus(requestId: string): Promise<ArchiveRequest> {
  return customInstance({
    url: `/archive/status/${requestId}`,
    method: "GET",
  });
}

async function getArchiveRequests(): Promise<ArchiveRequest[]> {
  return customInstance({
    url: "/archive/requests",
    method: "GET",
  });
}

async function exportAuditReport(filters: {
  action?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<Blob> {
  const params = new URLSearchParams();
  if (filters.action) params.append("action", filters.action);
  if (filters.dateFrom) params.append("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.append("dateTo", filters.dateTo);

  const response = await fetch(`/api/audit-logs/export?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${localStorage.getItem("token")}`, // TODO: Get from auth context
    },
  });

  if (!response.ok) {
    throw new Error("Failed to export audit report");
  }

  return response.blob();
}

export default function AuditPage() {
  const [selectedLog, setSelectedLog] = React.useState<AuditLog | null>(null);
  const [filters, setFilters] = React.useState({
    action: "",
    dateFrom: "",
    dateTo: "",
    page: 1,
  });
  const [archiveYear, setArchiveYear] = React.useState("");
  const [archiveQuarter, setArchiveQuarter] = React.useState("");
  const [activeArchiveRequest, setActiveArchiveRequest] = React.useState<string | null>(null);

  // Fetch audit logs
  const { data: auditData, isLoading } = useQuery({
    queryKey: ["audit-logs", filters],
    queryFn: () => getAuditLogs({ ...filters, limit: 50 }),
    staleTime: 30000, // 30 seconds - audit logs are relatively static
  });

  // Fetch archive requests
  const { data: archiveRequests } = useQuery({
    queryKey: ["archive-requests"],
    queryFn: getArchiveRequests,
    staleTime: 60000, // 1 minute
  });

  // Poll archive status if there's an active request
  const { data: archiveStatus } = useQuery({
    queryKey: ["archive-status", activeArchiveRequest],
    queryFn: () => getArchiveStatus(activeArchiveRequest!),
    enabled: !!activeArchiveRequest && activeArchiveRequest !== "",
    refetchInterval: (query) => {
      const data = query.state.data as ArchiveRequest | undefined;
      // Stop polling if available or failed
      if (data?.status === "AVAILABLE" || data?.status === "FAILED" || data?.status === "EXPIRED") {
        return false;
      }
      // Poll every 5 minutes for long-running archive requests
      return 300000; // 5 minutes
    },
    staleTime: 300000, // 5 minutes - archive status doesn't change frequently
  });

  // Request archive mutation
  const requestArchiveMutation = useMutation({
    mutationFn: ({ year, quarter }: { year: string; quarter?: string }) =>
      requestArchive(year, quarter),
    onSuccess: (data) => {
      toast.success(data.message);
      setActiveArchiveRequest(data.requestId);
      // Refetch archive requests
    },
    onError: (error: any) => {
      toast.error(`Failed to request archive: ${error.response?.data?.message || error.message}`);
    },
  });

  // Export mutation
  const exportMutation = useMutation({
    mutationFn: () => exportAuditReport(filters),
    onSuccess: (blob) => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-report-${new Date().toISOString().split("T")[0]}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success("Audit report exported successfully");
    },
    onError: (error: any) => {
      toast.error(`Failed to export: ${error.message}`);
    },
  });

  const handleRequestArchive = () => {
    if (!archiveYear) {
      toast.error("Please select a year");
      return;
    }
    requestArchiveMutation.mutate({
      year: archiveYear,
      quarter: archiveQuarter || undefined,
    });
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "warning" | "error" | "success"> = {
      REQUESTED: "default",
      IN_PROGRESS: "warning",
      AVAILABLE: "success",
      EXPIRED: "error",
      FAILED: "error",
    };
    return <Badge variant={variants[status] || "default"}>{status}</Badge>;
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Audit Logs</h1>
          <p className="text-gray-600 mt-1">10-year retention access (Tenant Admin only)</p>
        </div>
        <Button
          onClick={() => exportMutation.mutate()}
          disabled={exportMutation.isPending}
          variant="outline"
        >
          {exportMutation.isPending ? "Exporting..." : "Export Audit Report"}
        </Button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium mb-2">Action</label>
            <input
              type="text"
              value={filters.action}
              onChange={(e) => setFilters({ ...filters, action: e.target.value })}
              placeholder="Filter by action..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Date From</label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Date To</label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <div className="flex items-end">
            <Button
              onClick={() => setFilters({ action: "", dateFrom: "", dateTo: "", page: 1 })}
              variant="ghost"
            >
              Clear Filters
            </Button>
          </div>
        </div>
      </div>

      {/* Archive Section */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold mb-4">Archived Invoices (S3 Glacier)</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium mb-2">Year</label>
            <input
              type="text"
              value={archiveYear}
              onChange={(e) => setArchiveYear(e.target.value)}
              placeholder="e.g., 2023"
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Quarter (Optional)</label>
            <select
              value={archiveQuarter}
              onChange={(e) => setArchiveQuarter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="">All Quarters</option>
              <option value="Q1">Q1</option>
              <option value="Q2">Q2</option>
              <option value="Q3">Q3</option>
              <option value="Q4">Q4</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button
              onClick={handleRequestArchive}
              disabled={requestArchiveMutation.isPending || !archiveYear}
            >
              {requestArchiveMutation.isPending ? "Requesting..." : "Request Archive"}
            </Button>
          </div>
        </div>

        {archiveStatus && (
          <div className="mt-4 p-4 bg-blue-50 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold">Restore Status</span>
              {getStatusBadge(archiveStatus.status)}
            </div>
            {archiveStatus.status === "IN_PROGRESS" && (
              <p className="text-sm text-gray-600">
                Restoration in progress. This may take 4-12 hours for Glacier or 12-48 hours for Deep Archive.
                You will be notified when ready.
              </p>
            )}
            {archiveStatus.status === "AVAILABLE" && archiveStatus.downloadUrl && (
              <div className="mt-2">
                <Button
                  asChild
                  variant="outline"
                >
                  <a href={archiveStatus.downloadUrl} target="_blank" rel="noopener noreferrer">
                    Download Archive
                  </a>
                </Button>
                {archiveStatus.restoreExpiry && (
                  <p className="text-xs text-gray-500 mt-2">
                    Available until: {new Date(archiveStatus.restoreExpiry).toLocaleString()}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {archiveRequests && archiveRequests.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold mb-2">Previous Requests</h3>
            <div className="space-y-2">
              {archiveRequests.map((req) => (
                <div key={req.id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                  <span className="text-sm">
                    {req.year} {req.quarter || ""} - {getStatusBadge(req.status)}
                  </span>
                  {req.downloadUrl && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={req.downloadUrl} target="_blank" rel="noopener noreferrer">
                        Download
                      </a>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Audit Logs Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-6 py-4 border-b">
          <h2 className="text-lg font-semibold">Audit Logs</h2>
          {auditData && (
            <p className="text-sm text-gray-600 mt-1">
              Showing {auditData.data.length} of {auditData.total}
            </p>
          )}
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-gray-500">Loading audit logs...</div>
        ) : auditData && auditData.data.length > 0 ? (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Timestamp
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Actor
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Action
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Invoice ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {auditData.data.map((log) => (
                <tr key={log.id}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {log.actorEmail || log.performedBy || "System"}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <Badge variant="default">{log.action}</Badge>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-mono">
                    {log.invoiceId ? log.invoiceId.substring(0, 8) + "..." : "-"}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {(log.oldState || log.newState) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedLog(log)}
                      >
                        View Diff
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-8 text-center text-gray-500">No audit logs found</div>
        )}
      </div>

      {/* Diff Viewer Modal */}
      {selectedLog && (selectedLog.oldState || selectedLog.newState) && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-6xl w-full max-h-[90vh] overflow-auto">
            <div className="p-6 border-b flex justify-between items-center">
              <h2 className="text-xl font-bold">State Diff - {selectedLog.action}</h2>
              <Button variant="ghost" onClick={() => setSelectedLog(null)}>
                Close
              </Button>
            </div>
            <div className="p-6">
              <ReactDiffViewer
                oldValue={JSON.stringify(selectedLog.oldState || {}, null, 2)}
                newValue={JSON.stringify(selectedLog.newState || {}, null, 2)}
                splitView={true}
                leftTitle="Old State"
                rightTitle="New State"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



