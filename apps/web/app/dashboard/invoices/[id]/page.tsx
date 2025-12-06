"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { 
  ArrowLeft, 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  RefreshCw, 
  Download, 
  Clock,
  Send,
  Key,
  FileText,
  Loader2,
  Copy,
  ExternalLink,
  Pencil
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { customInstance } from "@/lib/axios";

// BIR Error Code Descriptions
const BIR_ERROR_INFO: Record<string, { title: string; description: string; remediation: string[] }> = {
  SUC001: {
    title: "Success",
    description: "Invoice was successfully transmitted and accepted by BIR.",
    remediation: [],
  },
  SYN002: {
    title: "Invalid Signature",
    description: "The JWS signature could not be verified. The public key used for verification does not match the registered key.",
    remediation: [
      "Verify your signing key is correctly registered with BIR",
      "Check if the key was rotated after this invoice was signed",
      "Re-sign the invoice with the current active key",
      "Contact BIR if the issue persists after re-signing",
    ],
  },
  SYN003: {
    title: "Duplicate Document",
    description: "This invoice has already been submitted to BIR with the same document ID.",
    remediation: [
      "Verify this is indeed a duplicate submission",
      "If intentional, acknowledge the duplicate to clear the error",
      "If not, check your invoice numbering system for conflicts",
      "Do NOT submit again - this may trigger audit flags",
    ],
  },
  FRS001: {
    title: "Service Unavailable",
    description: "BIR EIS API is temporarily unavailable. This is usually a transient error.",
    remediation: [
      "The system will automatically retry",
      "No action needed - monitor for status change",
      "If persistent, check BIR system status announcements",
    ],
  },
};

// Status badge configuration
const STATUS_CONFIG: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; icon: typeof CheckCircle }> = {
  DRAFT: { variant: "secondary", icon: FileText },
  SIGNED: { variant: "outline", icon: Key },
  QUEUED: { variant: "default", icon: Clock },
  TRANSMITTED: { variant: "default", icon: CheckCircle },
  FAILED: { variant: "destructive", icon: XCircle },
};

const BIR_STATUS_CONFIG: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; color: string }> = {
  PENDING: { variant: "secondary", color: "text-slate-600" },
  SUBMITTED: { variant: "default", color: "text-blue-600" },
  ACCEPTED: { variant: "default", color: "text-green-600" },
  ERROR: { variant: "destructive", color: "text-red-600" },
  REJECTED: { variant: "destructive", color: "text-red-600" },
  DUPLICATE: { variant: "outline", color: "text-yellow-600" },
};

export default function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const [showResignDialog, setShowResignDialog] = useState(false);
  const [showDuplicateDialog, setShowDuplicateDialog] = useState(false);

  // Fetch invoice data
  const { data: invoice, isLoading, error } = useQuery({
    queryKey: ["invoice", id],
    queryFn: async () => {
      const response = await customInstance.get(`/invoices/${id}`);
      return response.data;
    },
  });

  // Fetch audit logs for this invoice
  const { data: auditLogs } = useQuery({
    queryKey: ["invoice-audit", id],
    queryFn: async () => {
      const response = await customInstance.get(`/audit?invoiceId=${id}&limit=10`);
      return response.data.logs || [];
    },
    enabled: !!invoice,
  });

  // Retry transmission mutation
  const retryMutation = useMutation({
    mutationFn: async () => {
      const response = await customInstance.post(`/invoices/${id}/retry`);
      return response.data;
    },
    onSuccess: () => {
      toast.success("Invoice queued for retry transmission");
      queryClient.invalidateQueries({ queryKey: ["invoice", id] });
    },
    onError: (error: any) => {
      toast.error(error?.message || "Failed to retry transmission");
    },
  });

  // Re-sign mutation
  const resignMutation = useMutation({
    mutationFn: async () => {
      const response = await customInstance.post(`/invoices/${id}/resign`);
      return response.data;
    },
    onSuccess: () => {
      toast.success("Invoice re-signed with current key");
      setShowResignDialog(false);
      queryClient.invalidateQueries({ queryKey: ["invoice", id] });
    },
    onError: (error: any) => {
      toast.error(error?.message || "Failed to re-sign invoice");
    },
  });

  // Mark as duplicate mutation
  const duplicateMutation = useMutation({
    mutationFn: async () => {
      const response = await customInstance.post(`/invoices/${id}/acknowledge-duplicate`);
      return response.data;
    },
    onSuccess: () => {
      toast.success("Invoice acknowledged as duplicate");
      setShowDuplicateDialog(false);
      queryClient.invalidateQueries({ queryKey: ["invoice", id] });
    },
    onError: (error: any) => {
      toast.error(error?.message || "Failed to acknowledge duplicate");
    },
  });

  // Sign invoice mutation
  const signMutation = useMutation({
    mutationFn: async () => {
      const response = await customInstance.post(`/invoices/${id}/sign`);
      return response.data;
    },
    onSuccess: () => {
      toast.success("Invoice signed successfully with RS256");
      queryClient.invalidateQueries({ queryKey: ["invoice", id] });
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || error?.message || "Failed to sign invoice");
    },
  });

  // Copy to clipboard
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  // Error state
  if (error || !invoice) {
    return (
      <div className="container mx-auto p-8 text-center">
        <XCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
        <h2 className="text-xl font-bold">Invoice Not Found</h2>
        <p className="text-muted-foreground mt-2">
          The invoice you're looking for doesn't exist or you don't have access.
        </p>
        <Link href="/dashboard">
          <Button className="mt-4">Return to Dashboard</Button>
        </Link>
      </div>
    );
  }

  const errorInfo = invoice.errorCode ? BIR_ERROR_INFO[invoice.errorCode] : null;
  const showErrorBanner = invoice.birStatus === "ERROR" || invoice.birStatus === "DUPLICATE";
  const canEdit = invoice.status === "DRAFT";
  const canRetry = ["ERROR", "PENDING"].includes(invoice.birStatus) && invoice.jwsSignature;
  const canResign = invoice.errorCode === "SYN002";
  const canAcknowledgeDuplicate = invoice.errorCode === "SYN003" && invoice.birStatus !== "DUPLICATE";

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className="container mx-auto p-8 max-w-6xl space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/dashboard">
              <Button variant="outline" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-bold tracking-tight">{invoice.invoiceNumber}</h1>
                <Badge variant={STATUS_CONFIG[invoice.status]?.variant || "secondary"}>
                  {invoice.status}
                </Badge>
                {invoice.birStatus && (
                  <Badge variant={BIR_STATUS_CONFIG[invoice.birStatus]?.variant || "secondary"}>
                    BIR: {invoice.birStatus}
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground mt-1">
                Document ID: {invoice.documentId || id}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            {canEdit && (
              <>
                <Link href={`/dashboard/invoices/${id}/edit`}>
                  <Button variant="outline">
                    <Pencil className="h-4 w-4 mr-2" />
                    Edit
                  </Button>
                </Link>
                <Button 
                  onClick={() => signMutation.mutate()} 
                  disabled={signMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  {signMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Signing...
                    </>
                  ) : (
                    <>
                      <Key className="h-4 w-4 mr-2" />
                      Sign & Transmit
                    </>
                  )}
                </Button>
              </>
            )}
            <Button variant="outline">
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
            {canRetry && (
              <Button 
                onClick={() => retryMutation.mutate()} 
                disabled={retryMutation.isPending}
              >
                {retryMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-2" />
                )}
                Retry Transmission
              </Button>
            )}
            {canResign && (
              <Button 
                variant="secondary"
                onClick={() => setShowResignDialog(true)}
              >
                <Key className="h-4 w-4 mr-2" />
                Re-sign
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Error Banner */}
            {showErrorBanner && errorInfo && (
              <div className={`rounded-lg p-4 flex gap-4 ${
                invoice.birStatus === "DUPLICATE" 
                  ? "bg-yellow-50 border border-yellow-200" 
                  : "bg-red-50 border border-red-200"
              }`}>
                {invoice.birStatus === "DUPLICATE" ? (
                  <AlertTriangle className="h-6 w-6 text-yellow-600 shrink-0 mt-1" />
                ) : (
                  <XCircle className="h-6 w-6 text-red-600 shrink-0 mt-1" />
                )}
                <div className="flex-1">
                  <h3 className={`font-bold ${
                    invoice.birStatus === "DUPLICATE" ? "text-yellow-800" : "text-red-800"
                  }`}>
                    {errorInfo.title}
                  </h3>
                  <p className={`text-sm mt-1 ${
                    invoice.birStatus === "DUPLICATE" ? "text-yellow-700" : "text-red-700"
                  }`}>
                    Error Code: <span className="font-mono font-bold">{invoice.errorCode}</span>
                  </p>
                  <p className={`text-sm mt-1 ${
                    invoice.birStatus === "DUPLICATE" ? "text-yellow-600" : "text-red-600"
                  }`}>
                    {errorInfo.description}
                  </p>
                  
                  {/* Remediation Steps */}
                  {errorInfo.remediation.length > 0 && (
                    <div className="mt-4">
                      <p className="font-medium text-sm mb-2">Recommended Actions:</p>
                      <ul className="text-sm space-y-1 list-disc list-inside">
                        {errorInfo.remediation.map((step, index) => (
                          <li key={index}>{step}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex gap-2 mt-4">
                    {canResign && (
                      <Button 
                        size="sm" 
                        variant="outline" 
                        className="bg-white"
                        onClick={() => setShowResignDialog(true)}
                      >
                        <Key className="h-4 w-4 mr-2" />
                        Re-sign Invoice
                      </Button>
                    )}
                    {canAcknowledgeDuplicate && (
                      <Button 
                        size="sm" 
                        variant="outline" 
                        className="bg-white"
                        onClick={() => setShowDuplicateDialog(true)}
                      >
                        <CheckCircle className="h-4 w-4 mr-2" />
                        Acknowledge Duplicate
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Success Banner */}
            {invoice.birStatus === "ACCEPTED" && invoice.ackId && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex gap-4">
                <CheckCircle className="h-6 w-6 text-green-600 shrink-0 mt-1" />
                <div>
                  <h3 className="font-bold text-green-800">Successfully Transmitted</h3>
                  <p className="text-green-700 text-sm mt-1">
                    BIR Acknowledgement ID: <span className="font-mono font-bold">{invoice.ackId}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-2 h-6"
                      onClick={() => copyToClipboard(invoice.ackId)}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </p>
                  <p className="text-green-600 text-sm mt-1">
                    Transmitted at: {new Date(invoice.transmittedAt).toLocaleString()}
                  </p>
                </div>
              </div>
            )}

            {/* Invoice Data Card */}
            <Card>
              <CardHeader>
                <CardTitle>Invoice Data</CardTitle>
              </CardHeader>
              <CardContent>
                <Tabs defaultValue="details">
                  <TabsList className="mb-4">
                    <TabsTrigger value="details">Details</TabsTrigger>
                    <TabsTrigger value="items">Line Items</TabsTrigger>
                    <TabsTrigger value="signature">Signature</TabsTrigger>
                    <TabsTrigger value="raw">Raw JSON</TabsTrigger>
                  </TabsList>

                  <TabsContent value="details" className="space-y-4">
                    <div className="grid grid-cols-2 gap-y-4 text-sm">
                      <div>
                        <p className="text-muted-foreground">Invoice Number</p>
                        <p className="font-medium">{invoice.invoiceNumber}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Issue Date</p>
                        <p className="font-medium">{new Date(invoice.issueDate).toLocaleDateString()}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Seller TIN</p>
                        <p className="font-medium font-mono">{invoice.sellerTin}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Seller Name</p>
                        <p className="font-medium">{invoice.sellerName || "-"}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Buyer TIN</p>
                        <p className="font-medium font-mono">{invoice.buyerTin}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Buyer Name</p>
                        <p className="font-medium">{invoice.buyerName || "-"}</p>
                      </div>
                    </div>
                    <Separator />
                    <div className="grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground">Subtotal</p>
                        <p className="font-medium">₱{Number(invoice.totalAmount).toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">VAT</p>
                        <p className="font-medium">₱{Number(invoice.vatAmount || 0).toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Total</p>
                        <p className="font-bold text-lg">
                          ₱{(Number(invoice.totalAmount) + Number(invoice.vatAmount || 0)).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="items">
                    <div className="border rounded-md">
                      <div className="grid grid-cols-5 bg-muted/50 p-3 font-medium text-sm">
                        <div className="col-span-2">Description</div>
                        <div>Qty</div>
                        <div>Tax Code</div>
                        <div className="text-right">Amount</div>
                      </div>
                      {invoice.items?.map((item: any, index: number) => (
                        <div key={index} className="p-3 border-t grid grid-cols-5 text-sm">
                          <div className="col-span-2">{item.description}</div>
                          <div>{item.quantity}</div>
                          <div>
                            <Badge variant="outline">{item.taxCode || "V01"}</Badge>
                          </div>
                          <div className="text-right">₱{Number(item.amount).toLocaleString()}</div>
                        </div>
                      ))}
                      <div className="p-3 border-t grid grid-cols-5 text-sm font-bold bg-slate-50">
                        <div className="col-span-4 text-right pr-4">Total</div>
                        <div className="text-right">₱{Number(invoice.totalAmount).toLocaleString()}</div>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="signature">
                    <div className="space-y-4">
                      <div>
                        <p className="text-sm text-muted-foreground mb-1">JWS Signature</p>
                        {invoice.jwsSignature ? (
                          <div className="bg-slate-900 text-slate-50 p-4 rounded-md overflow-x-auto">
                            <code className="text-xs break-all">
                              {invoice.jwsSignature}
                            </code>
                          </div>
                        ) : (
                          <p className="text-muted-foreground">Not yet signed</p>
                        )}
                      </div>
                      {invoice.signingKeyId && (
                        <div>
                          <p className="text-sm text-muted-foreground">Signing Key ID</p>
                          <p className="font-mono text-sm">{invoice.signingKeyId}</p>
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="raw">
                    <pre className="bg-slate-900 text-slate-50 p-4 rounded-md overflow-x-auto text-xs font-mono">
                      {JSON.stringify(invoice.jwsPayload || invoice, null, 2)}
                    </pre>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Timeline */}
            <Card>
              <CardHeader>
                <CardTitle>Activity Timeline</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4 relative border-l-2 border-slate-200 ml-3 pl-6 pb-2">
                  {/* Invoice Created */}
                  <div className="relative">
                    <div className="absolute -left-[31px] bg-green-500 h-4 w-4 rounded-full border-2 border-white"></div>
                    <p className="text-sm font-medium">Invoice Created</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(invoice.createdAt).toLocaleString()}
                    </p>
                  </div>

                  {/* Signed */}
                  {invoice.jwsSignature && (
                    <div className="relative">
                      <div className="absolute -left-[31px] bg-blue-500 h-4 w-4 rounded-full border-2 border-white"></div>
                      <p className="text-sm font-medium">Signed (JWS RS256)</p>
                      <p className="text-xs text-muted-foreground">
                        Key: {invoice.signingKeyId?.substring(0, 12)}...
                      </p>
                    </div>
                  )}

                  {/* Transmission Result */}
                  {invoice.birStatus === "ACCEPTED" && (
                    <div className="relative">
                      <div className="absolute -left-[31px] bg-green-500 h-4 w-4 rounded-full border-2 border-white"></div>
                      <p className="text-sm font-medium text-green-600">Transmitted Successfully</p>
                      <p className="text-xs text-muted-foreground">
                        {invoice.transmittedAt && new Date(invoice.transmittedAt).toLocaleString()}
                      </p>
                    </div>
                  )}

                  {invoice.birStatus === "ERROR" && (
                    <div className="relative">
                      <div className="absolute -left-[31px] bg-red-500 h-4 w-4 rounded-full border-2 border-white"></div>
                      <p className="text-sm font-medium text-red-600">Transmission Failed</p>
                      <p className="text-xs text-muted-foreground">
                        Error: {invoice.errorCode}
                      </p>
                    </div>
                  )}

                  {/* Audit log entries */}
                  {auditLogs?.slice(0, 5).map((log: any, index: number) => (
                    <div key={log.id || index} className="relative">
                      <div className="absolute -left-[31px] bg-slate-400 h-4 w-4 rounded-full border-2 border-white"></div>
                      <p className="text-sm font-medium">{log.action}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                        {log.actorEmail && ` • ${log.actorEmail}`}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* System Metadata */}
            <Card>
              <CardHeader>
                <CardTitle>System Metadata</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Invoice ID</span>
                  <span className="font-mono text-xs">{invoice.id?.substring(0, 8)}...</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tenant ID</span>
                  <span className="font-mono text-xs">{invoice.tenantId?.substring(0, 8)}...</span>
                </div>
                {invoice.ackId && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">BIR ACK ID</span>
                    <span className="font-mono text-xs">{invoice.ackId}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Retry Count</span>
                  <span>{invoice.retryCount || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Last Updated</span>
                  <span className="text-xs">{new Date(invoice.updatedAt).toLocaleString()}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Re-sign Confirmation Dialog */}
      <AlertDialog open={showResignDialog} onOpenChange={setShowResignDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Re-sign Invoice?</AlertDialogTitle>
            <AlertDialogDescription>
              This will create a new JWS signature using the current active signing key. 
              The invoice will be re-queued for BIR transmission.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => resignMutation.mutate()}
              disabled={resignMutation.isPending}
            >
              {resignMutation.isPending ? "Re-signing..." : "Re-sign & Transmit"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Acknowledge Duplicate Dialog */}
      <AlertDialog open={showDuplicateDialog} onOpenChange={setShowDuplicateDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Acknowledge Duplicate?</AlertDialogTitle>
            <AlertDialogDescription>
              This confirms that the duplicate error (SYN003) is expected and no further 
              action is needed. The invoice will be marked as "Duplicate Acknowledged" 
              and removed from the error queue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => duplicateMutation.mutate()}
              disabled={duplicateMutation.isPending}
            >
              {duplicateMutation.isPending ? "Processing..." : "Acknowledge"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
