"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { Toaster, toast } from "sonner";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
  getSortedRowModel,
  SortingState,
  RowSelectionState,
} from "@tanstack/react-table";
import { format } from "date-fns";
import {
  Search,
  Filter,
  Download,
  RefreshCw,
  Send,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
  Plus,
  Eye,
  MoreHorizontal,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { customInstance } from "@/lib/axios";
import { cn } from "@/lib/utils";

// Types
type InvoiceStatus = "DRAFT" | "SIGNED" | "QUEUED" | "TRANSMITTED" | "FAILED";
type BirStatus = "PENDING" | "SUBMITTED" | "ACCEPTED" | "ERROR" | "REJECTED" | "DUPLICATE";

interface Invoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  sellerTin: string;
  buyerTin: string;
  buyerName?: string;
  totalAmount: string;
  status: InvoiceStatus;
  birStatus: BirStatus;
  birErrorCode?: string;
  ackId?: string;
  createdAt: string;
}

interface InvoicesResponse {
  data: Invoice[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// API functions
async function getInvoices(params: {
  status?: string;
  birStatus?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<InvoicesResponse> {
  const searchParams = new URLSearchParams();
  if (params.status) searchParams.set("status", params.status);
  if (params.birStatus) searchParams.set("birStatus", params.birStatus);
  if (params.dateFrom) searchParams.set("dateFrom", params.dateFrom);
  if (params.dateTo) searchParams.set("dateTo", params.dateTo);
  if (params.search) searchParams.set("search", params.search);
  if (params.page) searchParams.set("page", params.page.toString());
  if (params.limit) searchParams.set("limit", params.limit.toString());

  return customInstance<InvoicesResponse>({
    url: `/invoices?${searchParams.toString()}`,
    method: "GET",
  });
}

async function quickTransmit(): Promise<{ queued: number }> {
  return customInstance<{ queued: number }>({
    url: "/invoices/quick-transmit",
    method: "POST",
  });
}

async function bulkResign(invoiceIds: string[]): Promise<{ success: number; failed: number }> {
  return customInstance<{ success: number; failed: number }>({
    url: "/invoices/bulk/resign",
    method: "POST",
    data: { invoiceIds },
  });
}

// Status badge styling
function getStatusBadge(status: InvoiceStatus) {
  const styles: Record<InvoiceStatus, string> = {
    DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
    SIGNED: "bg-blue-100 text-blue-700 border-blue-200",
    QUEUED: "bg-yellow-100 text-yellow-700 border-yellow-200",
    TRANSMITTED: "bg-green-100 text-green-700 border-green-200",
    FAILED: "bg-red-100 text-red-700 border-red-200",
  };
  return styles[status] || "bg-slate-100 text-slate-700";
}

function getBirStatusBadge(status: BirStatus) {
  const styles: Record<BirStatus, string> = {
    PENDING: "bg-slate-100 text-slate-700 border-slate-200",
    SUBMITTED: "bg-blue-100 text-blue-700 border-blue-200",
    ACCEPTED: "bg-green-100 text-green-700 border-green-200",
    ERROR: "bg-red-100 text-red-700 border-red-200",
    REJECTED: "bg-red-100 text-red-700 border-red-200",
    DUPLICATE: "bg-amber-100 text-amber-700 border-amber-200",
  };
  return styles[status] || "bg-slate-100 text-slate-700";
}

// Filter presets
const filterPresets = [
  { label: "All Invoices", value: "all" },
  { label: "Needs Attention", value: "needs_attention" },
  { label: "Errors", value: "errors" },
  { label: "Recent (7 days)", value: "recent" },
  { label: "Pending Transmission", value: "pending" },
];

export default function InvoicesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  // State
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const [searchInput, setSearchInput] = React.useState(searchParams.get("search") || "");
  const [debouncedSearch] = useDebounce(searchInput, 300);
  const [activePreset, setActivePreset] = React.useState("all");

  // Filters from URL
  const filters = {
    status: searchParams.get("status") || undefined,
    birStatus: searchParams.get("birStatus") || undefined,
    dateFrom: searchParams.get("dateFrom") || undefined,
    dateTo: searchParams.get("dateTo") || undefined,
    search: debouncedSearch || undefined,
    page: parseInt(searchParams.get("page") || "1", 10),
    limit: parseInt(searchParams.get("limit") || "50", 10),
  };

  // Fetch invoices
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["invoices", filters],
    queryFn: () => getInvoices(filters),
  });

  // Mutations
  const quickTransmitMutation = useMutation({
    mutationFn: quickTransmit,
    onSuccess: (result) => {
      toast.success(`${result.queued} invoices queued for transmission`);
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: () => {
      toast.error("Failed to queue invoices for transmission");
    },
  });

  const bulkResignMutation = useMutation({
    mutationFn: bulkResign,
    onSuccess: (result) => {
      toast.success(`${result.success} invoices re-signed successfully`);
      setRowSelection({});
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: () => {
      toast.error("Failed to re-sign invoices");
    },
  });

  // Update URL params
  const updateFilters = (newFilters: Partial<typeof filters>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(newFilters).forEach(([key, value]) => {
      if (value) {
        params.set(key, value.toString());
      } else {
        params.delete(key);
      }
    });
    router.push(`/dashboard/invoices?${params.toString()}`);
  };

  // Handle preset change
  const handlePresetChange = (preset: string) => {
    setActivePreset(preset);
    const params = new URLSearchParams();
    params.set("page", "1");

    switch (preset) {
      case "needs_attention":
        params.set("birStatus", "ERROR,REJECTED");
        break;
      case "errors":
        params.set("status", "FAILED");
        break;
      case "recent":
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        params.set("dateFrom", weekAgo.toISOString().split("T")[0]);
        break;
      case "pending":
        params.set("status", "SIGNED,QUEUED");
        break;
      default:
        // All invoices - no filters
        break;
    }

    router.push(`/dashboard/invoices?${params.toString()}`);
  };

  // Clear all filters
  const clearFilters = () => {
    setSearchInput("");
    setActivePreset("all");
    router.push("/dashboard/invoices");
  };

  // Export to CSV
  const exportToCsv = () => {
    if (!data?.data) return;

    const headers = ["Invoice #", "Issue Date", "Seller TIN", "Buyer TIN", "Total", "Status", "BIR Status"];
    const rows = data.data.map((inv) => [
      inv.invoiceNumber,
      format(new Date(inv.issueDate), "yyyy-MM-dd"),
      inv.sellerTin,
      inv.buyerTin,
      inv.totalAmount,
      inv.status,
      inv.birStatus,
    ]);

    const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoices-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  // Selected invoice IDs
  const selectedIds = Object.keys(rowSelection).filter((key) => rowSelection[key]);

  // Table columns
  const columns: ColumnDef<Invoice>[] = [
    {
      id: "select",
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Select all"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label="Select row"
        />
      ),
      enableSorting: false,
    },
    {
      accessorKey: "invoiceNumber",
      header: "Invoice #",
      cell: ({ row }) => (
        <Link
          href={`/dashboard/invoices/${row.original.id}`}
          className="font-medium text-blue-600 hover:underline"
        >
          {row.getValue("invoiceNumber")}
        </Link>
      ),
    },
    {
      accessorKey: "issueDate",
      header: "Issue Date",
      cell: ({ row }) => format(new Date(row.getValue("issueDate")), "MMM dd, yyyy"),
    },
    {
      accessorKey: "buyerTin",
      header: "Buyer TIN",
    },
    {
      accessorKey: "totalAmount",
      header: "Total",
      cell: ({ row }) => {
        const amount = parseFloat(row.getValue("totalAmount") || "0");
        return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2 })}`;
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant="outline" className={cn("text-xs", getStatusBadge(row.getValue("status")))}>
          {row.getValue("status")}
        </Badge>
      ),
    },
    {
      accessorKey: "birStatus",
      header: "BIR Status",
      cell: ({ row }) => (
        <Badge variant="outline" className={cn("text-xs", getBirStatusBadge(row.getValue("birStatus")))}>
          {row.getValue("birStatus")}
        </Badge>
      ),
    },
    {
      id: "actions",
      cell: ({ row }) => (
        <Button variant="ghost" size="icon" asChild>
          <Link href={`/dashboard/invoices/${row.original.id}`}>
            <Eye className="h-4 w-4" />
          </Link>
        </Button>
      ),
    },
  ];

  // Table instance
  const table = useReactTable({
    data: data?.data || [],
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getRowId: (row) => row.id,
    state: {
      sorting,
      rowSelection,
    },
  });

  const pagination = data?.pagination || { page: 1, limit: 50, total: 0, totalPages: 1 };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Invoices</h1>
            <p className="text-muted-foreground">
              Manage and track all your invoice submissions
            </p>
          </div>
          <Link href="/dashboard/invoices/new">
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              New Invoice
            </Button>
          </Link>
        </div>

        {/* Filters & Actions Card */}
        <Card>
          <CardContent className="pt-6">
            {/* Filter Presets */}
            <div className="flex flex-wrap gap-2 mb-4">
              {filterPresets.map((preset) => (
                <Button
                  key={preset.value}
                  variant={activePreset === preset.value ? "default" : "outline"}
                  size="sm"
                  onClick={() => handlePresetChange(preset.value)}
                >
                  {preset.label}
                </Button>
              ))}
            </div>

            {/* Search & Filters */}
            <div className="flex flex-col lg:flex-row gap-4">
              {/* Search */}
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by invoice #, TIN, or buyer name..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-10"
                />
              </div>

              {/* Status Filter */}
              <Select
                value={filters.status || "all"}
                onValueChange={(value) => updateFilters({ status: value === "all" ? undefined : value, page: 1 })}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="DRAFT">Draft</SelectItem>
                  <SelectItem value="SIGNED">Signed</SelectItem>
                  <SelectItem value="QUEUED">Queued</SelectItem>
                  <SelectItem value="TRANSMITTED">Transmitted</SelectItem>
                  <SelectItem value="FAILED">Failed</SelectItem>
                </SelectContent>
              </Select>

              {/* BIR Status Filter */}
              <Select
                value={filters.birStatus || "all"}
                onValueChange={(value) => updateFilters({ birStatus: value === "all" ? undefined : value, page: 1 })}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="BIR Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All BIR Statuses</SelectItem>
                  <SelectItem value="PENDING">Pending</SelectItem>
                  <SelectItem value="SUBMITTED">Submitted</SelectItem>
                  <SelectItem value="ACCEPTED">Accepted</SelectItem>
                  <SelectItem value="ERROR">Error</SelectItem>
                  <SelectItem value="REJECTED">Rejected</SelectItem>
                  <SelectItem value="DUPLICATE">Duplicate</SelectItem>
                </SelectContent>
              </Select>

              {/* Clear Filters */}
              {(filters.status || filters.birStatus || filters.search) && (
                <Button variant="ghost" size="icon" onClick={clearFilters}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>

            {/* Bulk Actions */}
            {selectedIds.length > 0 && (
              <div className="flex items-center gap-4 mt-4 p-3 bg-blue-50 rounded-lg">
                <span className="text-sm font-medium">
                  {selectedIds.length} invoice(s) selected
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => bulkResignMutation.mutate(selectedIds)}
                  disabled={bulkResignMutation.isPending}
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Re-sign Selected
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRowSelection({})}
                >
                  Clear Selection
                </Button>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex justify-between items-center mt-4 pt-4 border-t">
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetch()}
                  disabled={isLoading}
                >
                  <RefreshCw className={cn("h-4 w-4 mr-2", isLoading && "animate-spin")} />
                  Refresh
                </Button>
                <Button variant="outline" size="sm" onClick={exportToCsv}>
                  <Download className="h-4 w-4 mr-2" />
                  Export CSV
                </Button>
              </div>
              <Button
                onClick={() => quickTransmitMutation.mutate()}
                disabled={quickTransmitMutation.isPending}
              >
                <Send className="h-4 w-4 mr-2" />
                {quickTransmitMutation.isPending ? "Queuing..." : "Quick Transmit All"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            <div className="rounded-md border-0">
              <Table>
                <TableHeader>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow key={headerGroup.id}>
                      {headerGroup.headers.map((header) => (
                        <TableHead key={header.id}>
                          {header.isPlaceholder
                            ? null
                            : flexRender(header.column.columnDef.header, header.getContext())}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={columns.length} className="h-24 text-center">
                        <div className="flex items-center justify-center">
                          <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : table.getRowModel().rows?.length ? (
                    table.getRowModel().rows.map((row) => (
                      <TableRow
                        key={row.id}
                        data-state={row.getIsSelected() && "selected"}
                        className="hover:bg-slate-50"
                      >
                        {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id}>
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={columns.length} className="h-24 text-center">
                        No invoices found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between px-4 py-4 border-t">
              <div className="text-sm text-muted-foreground">
                Showing {((pagination.page - 1) * pagination.limit) + 1} to{" "}
                {Math.min(pagination.page * pagination.limit, pagination.total)} of{" "}
                {pagination.total} invoices
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => updateFilters({ page: 1 })}
                  disabled={pagination.page === 1}
                >
                  <ChevronsLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => updateFilters({ page: pagination.page - 1 })}
                  disabled={pagination.page === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm px-2">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => updateFilters({ page: pagination.page + 1 })}
                  disabled={pagination.page === pagination.totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => updateFilters({ page: pagination.totalPages })}
                  disabled={pagination.page === pagination.totalPages}
                >
                  <ChevronsRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

