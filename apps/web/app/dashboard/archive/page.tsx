"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import {
  Archive,
  Download,
  Clock,
  Calendar,
  Loader2,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

// Types
interface ArchiveRequest {
  id: string;
  year: number;
  quarter: number;
  status: "requested" | "processing" | "ready" | "expired";
  requestedAt: string;
  readyAt?: string;
  expiresAt?: string;
  downloadUrl?: string;
  invoiceCount: number;
}

// Mock API
async function getArchiveRequests(): Promise<ArchiveRequest[]> {
  await new Promise((resolve) => setTimeout(resolve, 500));
  return [
    {
      id: "1",
      year: 2024,
      quarter: 3,
      status: "ready",
      requestedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      readyAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
      expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
      downloadUrl: "#",
      invoiceCount: 4523,
    },
    {
      id: "2",
      year: 2024,
      quarter: 2,
      status: "processing",
      requestedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      invoiceCount: 3891,
    },
    {
      id: "3",
      year: 2024,
      quarter: 1,
      status: "expired",
      requestedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      readyAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
      expiresAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      invoiceCount: 4102,
    },
  ];
}

async function createArchiveRequest(year: number, quarter: number): Promise<ArchiveRequest> {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return {
    id: Math.random().toString(36).substr(2, 9),
    year,
    quarter,
    status: "requested",
    requestedAt: new Date().toISOString(),
    invoiceCount: 0,
  };
}

// Status badge
function getStatusBadge(status: string) {
  switch (status) {
    case "ready":
      return (
        <Badge variant="outline" className="bg-green-100 text-green-700 border-green-200">
          <CheckCircle className="h-3 w-3 mr-1" />
          Ready
        </Badge>
      );
    case "processing":
      return (
        <Badge variant="outline" className="bg-blue-100 text-blue-700 border-blue-200">
          <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
          Processing
        </Badge>
      );
    case "requested":
      return (
        <Badge variant="outline" className="bg-yellow-100 text-yellow-700 border-yellow-200">
          <Clock className="h-3 w-3 mr-1" />
          Requested
        </Badge>
      );
    case "expired":
      return (
        <Badge variant="outline" className="bg-slate-100 text-slate-500 border-slate-200">
          <AlertCircle className="h-3 w-3 mr-1" />
          Expired
        </Badge>
      );
    default:
      return null;
  }
}

export default function ArchivePage() {
  const queryClient = useQueryClient();
  const [newRequest, setNewRequest] = React.useState({
    year: new Date().getFullYear().toString(),
    quarter: "1",
  });

  // Fetch requests
  const { data: requests = [], isLoading } = useQuery({
    queryKey: ["archive-requests"],
    queryFn: getArchiveRequests,
    refetchInterval: 30000, // Poll every 30 seconds
  });

  // Create request mutation
  const createMutation = useMutation({
    mutationFn: () =>
      createArchiveRequest(parseInt(newRequest.year), parseInt(newRequest.quarter)),
    onSuccess: () => {
      toast.success("Archive request submitted. You'll be notified when ready.");
      queryClient.invalidateQueries({ queryKey: ["archive-requests"] });
    },
    onError: () => {
      toast.error("Failed to submit archive request");
    },
  });

  // Generate year options (last 10 years)
  const yearOptions = Array.from({ length: 10 }, (_, i) => {
    const year = new Date().getFullYear() - i;
    return { value: year.toString(), label: year.toString() };
  });

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6 max-w-5xl">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Archive Retrieval</h1>
          <p className="text-muted-foreground">
            Request historical invoice data from cold storage (S3 Glacier)
          </p>
        </div>

        {/* Info Card */}
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="pt-6">
            <div className="flex gap-3">
              <Archive className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-blue-800">10-Year Compliance Retention</p>
                <p className="text-sm text-blue-700 mt-1">
                  All invoices older than 1 year are automatically archived to S3 Glacier
                  for BIR compliance. Retrieval typically takes 3-5 hours. Downloads are
                  available for 24 hours.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* New Request */}
        <Card>
          <CardHeader>
            <CardTitle>Request Archive</CardTitle>
            <CardDescription>
              Request historical data for a specific quarter
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-4 items-end">
              <div className="space-y-2">
                <Label>Year</Label>
                <Select
                  value={newRequest.year}
                  onValueChange={(value) =>
                    setNewRequest((prev) => ({ ...prev, year: value }))
                  }
                >
                  <SelectTrigger className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {yearOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Quarter</Label>
                <Select
                  value={newRequest.quarter}
                  onValueChange={(value) =>
                    setNewRequest((prev) => ({ ...prev, quarter: value }))
                  }
                >
                  <SelectTrigger className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Q1 (Jan-Mar)</SelectItem>
                    <SelectItem value="2">Q2 (Apr-Jun)</SelectItem>
                    <SelectItem value="3">Q3 (Jul-Sep)</SelectItem>
                    <SelectItem value="4">Q4 (Oct-Dec)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Archive className="h-4 w-4 mr-2" />
                )}
                Request Archive
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Requests Table */}
        <Card>
          <CardHeader>
            <CardTitle>Archive Requests</CardTitle>
            <CardDescription>Your recent archive retrieval requests</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : requests.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No archive requests yet
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Period</TableHead>
                    <TableHead>Invoices</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Requested</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead className="w-[100px]">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell className="font-medium">
                        {req.year} Q{req.quarter}
                      </TableCell>
                      <TableCell>{req.invoiceCount.toLocaleString()}</TableCell>
                      <TableCell>{getStatusBadge(req.status)}</TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {formatDistanceToNow(new Date(req.requestedAt), {
                          addSuffix: true,
                        })}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {req.expiresAt
                          ? new Date(req.expiresAt) > new Date()
                            ? formatDistanceToNow(new Date(req.expiresAt), {
                                addSuffix: true,
                              })
                            : "Expired"
                          : "-"}
                      </TableCell>
                      <TableCell>
                        {req.status === "ready" && req.downloadUrl && (
                          <Button size="sm" asChild>
                            <a href={req.downloadUrl}>
                              <Download className="h-4 w-4 mr-1" />
                              Download
                            </a>
                          </Button>
                        )}
                        {req.status === "expired" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setNewRequest({
                                year: req.year.toString(),
                                quarter: req.quarter.toString(),
                              });
                            }}
                          >
                            Re-request
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

