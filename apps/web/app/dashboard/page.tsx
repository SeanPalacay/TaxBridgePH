"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { Toaster, toast } from "sonner";
import { KPICard } from "@/components/kpi-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileText, Clock, Bell, XCircle, Search } from "lucide-react";
import { customInstance } from "@/lib/axios";

// Types
type InvoiceStatus = "DRAFT" | "SIGNED" | "QUEUED" | "TRANSMITTED" | "FAILED";
type BirStatus = "PENDING" | "SUBMITTED" | "ACCEPTED" | "ERROR" | "REJECTED";

interface Invoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  sellerTin: string;
  buyerTin: string;
  totalAmount: string;
  status: InvoiceStatus;
  birStatus: BirStatus;
  createdAt: string;
}

interface ComplianceKPIs {
  pendingTransmission: number;
  approachingDeadline: number;
  overdue: number;
  rejected: number;
}

interface DeadlineAlert {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  ageHours: number;
}

// API functions
async function getKPIs(): Promise<ComplianceKPIs> {
  return customInstance<ComplianceKPIs>({
    url: "/invoices/kpis",
    method: "GET",
  });
}

async function getDeadlineWatchdog(lastCheck?: string): Promise<DeadlineAlert[]> {
  const params = lastCheck ? `?lastCheck=${encodeURIComponent(lastCheck)}` : "";
  return customInstance<DeadlineAlert[]>({
    url: `/invoices/deadline-watchdog${params}`,
    method: "GET",
  });
}

async function getInvoices(filters: {
  status?: string[];
  birStatus?: string[];
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: Invoice[]; total: number; page: number; limit: number }> {
  const params = new URLSearchParams();
  if (filters.status?.length) params.append("status", filters.status.join(","));
  if (filters.birStatus?.length) params.append("birStatus", filters.birStatus.join(","));
  if (filters.dateFrom) params.append("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.append("dateTo", filters.dateTo);
  if (filters.search) params.append("search", filters.search);
  if (filters.page) params.append("page", filters.page.toString());
  if (filters.limit) params.append("limit", filters.limit.toString());

  return customInstance({
    url: `/invoices?${params.toString()}`,
    method: "GET",
  });
}

async function quickTransmit(): Promise<{ count: number; jobIds: string[] }> {
  return customInstance({
    url: "/invoices/quick-transmit",
    method: "POST",
  });
}

import Link from "next/link";
import { Plus } from "lucide-react";

export default function DashboardPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();

  // State
  const [preset, setPreset] = React.useState<string>("");
  const [searchInput, setSearchInput] = React.useState<string>("");
  const [debouncedSearch] = useDebounce(searchInput, 300);

  // Query for KPIs
  const { data: kpis } = useQuery({
    queryKey: ["kpis"],
    queryFn: getKPIs,
    refetchInterval: 30000, // Refetch every 30 seconds
  });

  // Query for invoices
  const {
    data: invoicesData,
    isLoading: invoicesLoading,
  } = useQuery({
    queryKey: ["invoices", preset, debouncedSearch],
    queryFn: () => {
      const filters: {
        status?: string[];
        birStatus?: string[];
        dateFrom?: string;
        dateTo?: string;
        search?: string;
        page?: number;
        limit?: number;
      } = {};

      // Apply preset filters
      if (preset === "needs-attention") {
        filters.status = ["SIGNED", "QUEUED"];
        filters.birStatus = ["PENDING"];
      } else if (preset === "this-week") {
        const now = new Date();
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        filters.dateFrom = weekAgo.toISOString().split("T")[0];
      } else if (preset === "failed") {
        filters.status = ["FAILED"];
        filters.birStatus = ["ERROR", "REJECTED"];
      }

      // Apply search
      if (debouncedSearch) {
        filters.search = debouncedSearch;
      }

      filters.page = 1;
      filters.limit = 50;

      return getInvoices(filters);
    },
  });

  // Mutation for quick transmit
  const quickTransmitMutation = useMutation({
    mutationFn: quickTransmit,
    onSuccess: (data) => {
      toast.success(`Queued ${data.count} invoices for transmission`);
      queryClient.invalidateQueries({ queryKey: ["kpis"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || "Failed to queue invoices");
    },
  });

  // Update filters helper
  const updateFilters = React.useCallback((updates: { preset?: string; search?: string }) => {
    if (updates.preset !== undefined) {
      setPreset(updates.preset);
    }
    if (updates.search !== undefined) {
      setSearchInput(updates.search);
    }
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-8">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div className="space-y-1">
            <h1 className="text-4xl font-bold tracking-tight">Dashboard</h1>
            <p className="text-lg text-muted-foreground">BIR EIS Compliance Overview</p>
          </div>
          <div className="flex gap-2">
            <Link href="/dashboard/invoices/new">
              <Button size="lg" className="shadow-md gap-2">
                <Plus className="h-4 w-4" />
                New Invoice
              </Button>
            </Link>
            {kpis && (kpis.approachingDeadline > 0 || kpis.overdue > 0) && (
              <Button
                onClick={() => quickTransmitMutation.mutate()}
                disabled={quickTransmitMutation.isPending}
                size="lg"
                className="shadow-md"
                variant="destructive"
              >
                {quickTransmitMutation.isPending
                  ? "Queuing..."
                  : `Quick Transmit (${kpis.approachingDeadline + kpis.overdue})`}
              </Button>
            )}
          </div>
        </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <KPICard
          title="Pending Transmission"
          value={kpis?.pendingTransmission || 0}
          description="Signed < 48hrs"
          icon={FileText}
          variant="default"
        />
        <KPICard
          title="Approaching Deadline"
          value={kpis?.approachingDeadline || 0}
          description="48-72hrs old"
          icon={Clock}
          variant="warning"
        />
        <KPICard
          title="Overdue"
          value={kpis?.overdue || 0}
          description="> 72hrs old"
          icon={Bell}
          variant="danger"
        />
        <KPICard
          title="Rejected"
          value={kpis?.rejected || 0}
          description="BIR errors"
          icon={XCircle}
          variant="danger"
        />
      </div>

      {/* Filters Card */}
      <Card>
        <CardHeader>
          <CardTitle>Filters & Search</CardTitle>
          <CardDescription>Filter and search your invoices</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Preset Filters */}
          <div>
            <label className="block text-sm font-medium mb-3">Quick Filters</label>
            <div className="flex gap-2 flex-wrap">
              <Button
                size="sm"
                variant={preset === "needs-attention" ? "default" : "outline"}
                onClick={() => updateFilters({ preset: "needs-attention" })}
              >
                Needs Attention
              </Button>
              <Button
                size="sm"
                variant={preset === "this-week" ? "default" : "outline"}
                onClick={() => updateFilters({ preset: "this-week" })}
              >
                This Week
              </Button>
              <Button
                size="sm"
                variant={preset === "failed" ? "default" : "outline"}
                onClick={() => updateFilters({ preset: "failed" })}
              >
                Failed
              </Button>
              {preset && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => updateFilters({ preset: "" })}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          {/* Search */}
          <div>
            <label className="block text-sm font-medium mb-3">
              Search (Invoice #, TIN)
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  updateFilters({ search: e.target.value });
                }}
                placeholder="Search invoices..."
                className="pl-10"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Invoices Table */}
      <Card>
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
          {invoicesData && (
            <CardDescription>
              Showing {invoicesData.data.length} of {invoicesData.total} invoices
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          {invoicesLoading ? (
            <div className="py-8 text-center text-muted-foreground">
              Loading invoices...
            </div>
          ) : invoicesData && invoicesData.data.length > 0 ? (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice #</TableHead>
                    <TableHead>Issue Date</TableHead>
                    <TableHead>Seller TIN</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>BIR Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoicesData.data.map((invoice) => (
                    <TableRow key={invoice.id}>
                      <TableCell className="font-mono">
                        {invoice.invoiceNumber}
                      </TableCell>
                      <TableCell>
                        {new Date(invoice.issueDate).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="font-mono">
                        {invoice.sellerTin}
                      </TableCell>
                      <TableCell>
                        ₱{parseFloat(invoice.totalAmount).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            invoice.status === "SIGNED"
                              ? "default"
                              : invoice.status === "FAILED"
                                ? "destructive"
                                : "secondary"
                          }
                        >
                          {invoice.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            invoice.birStatus === "ERROR" || invoice.birStatus === "REJECTED"
                              ? "destructive"
                              : invoice.birStatus === "ACCEPTED"
                                ? "default"
                                : "secondary"
                          }
                        >
                          {invoice.birStatus}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="py-8 text-center text-muted-foreground">
              No invoices found. Try adjusting your filters.
            </div>
          )}
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

