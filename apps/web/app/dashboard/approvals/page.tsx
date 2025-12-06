"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import {
  CheckCircle,
  XCircle,
  Clock,
  FileText,
  User,
  Calendar,
  Loader2,
  Eye,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

// Types
interface PendingBatch {
  id: string;
  fileName: string;
  uploadedBy: string;
  uploadedAt: string;
  invoiceCount: number;
  totalAmount: string;
  status: "pending_approval" | "approved" | "rejected";
  sampleInvoices: {
    invoiceNumber: string;
    buyerTin: string;
    amount: string;
  }[];
}

// Mock API
async function getPendingBatches(): Promise<PendingBatch[]> {
  await new Promise((resolve) => setTimeout(resolve, 500));
  return [
    {
      id: "1",
      fileName: "invoices_december_2024.csv",
      uploadedBy: "john.doe@company.com",
      uploadedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      invoiceCount: 1250,
      totalAmount: "4,523,890.50",
      status: "pending_approval",
      sampleInvoices: [
        { invoiceNumber: "INV-2024-001", buyerTin: "123456789012", amount: "5,250.00" },
        { invoiceNumber: "INV-2024-002", buyerTin: "234567890123", amount: "12,800.00" },
        { invoiceNumber: "INV-2024-003", buyerTin: "345678901234", amount: "3,400.00" },
      ],
    },
    {
      id: "2",
      fileName: "Q4_bulk_upload.csv",
      uploadedBy: "jane.smith@company.com",
      uploadedAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
      invoiceCount: 892,
      totalAmount: "2,891,230.75",
      status: "pending_approval",
      sampleInvoices: [
        { invoiceNumber: "INV-Q4-001", buyerTin: "456789012345", amount: "8,100.00" },
        { invoiceNumber: "INV-Q4-002", buyerTin: "567890123456", amount: "15,200.00" },
      ],
    },
  ];
}

async function approveBatch(batchId: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

async function rejectBatch(batchId: string, reason: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

export default function ApprovalsPage() {
  const queryClient = useQueryClient();
  const [selectedBatch, setSelectedBatch] = React.useState<PendingBatch | null>(null);
  const [showReviewDialog, setShowReviewDialog] = React.useState(false);
  const [showRejectDialog, setShowRejectDialog] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState("");

  // Fetch pending batches
  const { data: batches = [], isLoading } = useQuery({
    queryKey: ["pending-batches"],
    queryFn: getPendingBatches,
  });

  // Approve mutation
  const approveMutation = useMutation({
    mutationFn: (batchId: string) => approveBatch(batchId),
    onSuccess: () => {
      toast.success("Batch approved and queued for signing");
      queryClient.invalidateQueries({ queryKey: ["pending-batches"] });
      setShowReviewDialog(false);
      setSelectedBatch(null);
    },
    onError: () => {
      toast.error("Failed to approve batch");
    },
  });

  // Reject mutation
  const rejectMutation = useMutation({
    mutationFn: ({ batchId, reason }: { batchId: string; reason: string }) =>
      rejectBatch(batchId, reason),
    onSuccess: () => {
      toast.success("Batch rejected. Uploader has been notified.");
      queryClient.invalidateQueries({ queryKey: ["pending-batches"] });
      setShowRejectDialog(false);
      setSelectedBatch(null);
      setRejectReason("");
    },
    onError: () => {
      toast.error("Failed to reject batch");
    },
  });

  const handleReview = (batch: PendingBatch) => {
    setSelectedBatch(batch);
    setShowReviewDialog(true);
  };

  const handleApprove = () => {
    if (selectedBatch) {
      approveMutation.mutate(selectedBatch.id);
    }
  };

  const handleReject = () => {
    if (selectedBatch && rejectReason) {
      rejectMutation.mutate({ batchId: selectedBatch.id, reason: rejectReason });
    }
  };

  const pendingCount = batches.filter((b) => b.status === "pending_approval").length;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6">
        {/* Header */}
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight">Batch Approvals</h1>
              {pendingCount > 0 && (
                <Badge className="bg-yellow-500">{pendingCount} Pending</Badge>
              )}
            </div>
            <p className="text-muted-foreground">
              Review and approve bulk invoice uploads before signing
            </p>
          </div>
        </div>

        {/* Info Card */}
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="pt-6">
            <div className="flex gap-3">
              <CheckCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-blue-800">Approval Workflow</p>
                <p className="text-sm text-blue-700 mt-1">
                  CSV uploads require manager approval before invoices are signed with
                  your BIR-registered key. Review sample data to ensure accuracy.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Pending Batches */}
        <Card>
          <CardHeader>
            <CardTitle>Pending Approval</CardTitle>
            <CardDescription>
              Bulk uploads awaiting your review
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : batches.length === 0 ? (
              <div className="text-center py-12">
                <CheckCircle className="h-12 w-12 mx-auto text-green-500 mb-3" />
                <p className="text-lg font-medium">All caught up!</p>
                <p className="text-muted-foreground">
                  No batches pending approval
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>File</TableHead>
                    <TableHead>Uploaded By</TableHead>
                    <TableHead>Invoices</TableHead>
                    <TableHead>Total Amount</TableHead>
                    <TableHead>Uploaded</TableHead>
                    <TableHead className="w-[150px]">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batches.map((batch) => (
                    <TableRow key={batch.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">{batch.fileName}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span className="text-sm">{batch.uploadedBy}</span>
                        </div>
                      </TableCell>
                      <TableCell>{batch.invoiceCount.toLocaleString()}</TableCell>
                      <TableCell className="font-medium">
                        ₱{batch.totalAmount}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDistanceToNow(new Date(batch.uploadedAt), {
                          addSuffix: true,
                        })}
                      </TableCell>
                      <TableCell>
                        <Button size="sm" onClick={() => handleReview(batch)}>
                          <Eye className="h-4 w-4 mr-1" />
                          Review
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Review Dialog */}
      <Dialog open={showReviewDialog} onOpenChange={setShowReviewDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Review Batch Upload</DialogTitle>
            <DialogDescription>
              Verify the data before approving for signing
            </DialogDescription>
          </DialogHeader>

          {selectedBatch && (
            <div className="space-y-4 py-4">
              {/* Batch Info */}
              <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 rounded-lg">
                <div>
                  <p className="text-sm text-muted-foreground">File Name</p>
                  <p className="font-medium">{selectedBatch.fileName}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Uploaded By</p>
                  <p className="font-medium">{selectedBatch.uploadedBy}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Invoice Count</p>
                  <p className="font-medium">
                    {selectedBatch.invoiceCount.toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Amount</p>
                  <p className="font-medium">₱{selectedBatch.totalAmount}</p>
                </div>
              </div>

              {/* Sample Invoices */}
              <div>
                <h4 className="font-medium mb-2">Sample Invoices (Preview)</h4>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice #</TableHead>
                      <TableHead>Buyer TIN</TableHead>
                      <TableHead>Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedBatch.sampleInvoices.map((inv, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono text-sm">
                          {inv.invoiceNumber}
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {inv.buyerTin}
                        </TableCell>
                        <TableCell>₱{inv.amount}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <p className="text-xs text-muted-foreground mt-2">
                  Showing 3 of {selectedBatch.invoiceCount} invoices
                </p>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="destructive"
              onClick={() => {
                setShowReviewDialog(false);
                setShowRejectDialog(true);
              }}
            >
              <ThumbsDown className="h-4 w-4 mr-2" />
              Reject
            </Button>
            <Button
              onClick={handleApprove}
              disabled={approveMutation.isPending}
            >
              {approveMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <ThumbsUp className="h-4 w-4 mr-2" />
              )}
              Approve & Sign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Batch</DialogTitle>
            <DialogDescription>
              Provide a reason for rejection. The uploader will be notified.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-4">
            <div className="space-y-2">
              <Label>Rejection Reason</Label>
              <Input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g., Invalid TIN format in rows 45-67"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowRejectDialog(false);
                setShowReviewDialog(true);
              }}
            >
              Back
            </Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={!rejectReason || rejectMutation.isPending}
            >
              {rejectMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4 mr-2" />
              )}
              Confirm Rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

