"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft,
  Key,
  Plus,
  Copy,
  Trash2,
  Loader2,
  Eye,
  EyeOff,
  Clock,
  ShieldCheck,
  AlertTriangle,
  CheckCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { customInstance } from "@/lib/axios";
import { formatDistanceToNow, format } from "date-fns";

// Types
interface ApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  permissions: string[];
  isActive: boolean;
  lastUsedAt?: string;
  expiresAt?: string;
  rateLimit: string;
  createdAt: string;
}

interface CreateApiKeyResponse extends ApiKey {
  key: string;
}

// API functions
async function getApiKeys(): Promise<ApiKey[]> {
  return customInstance<ApiKey[]>({
    url: "/api-keys",
    method: "GET",
  });
}

async function createApiKey(data: {
  name: string;
  permissions?: string[];
  expiresInDays?: number;
  rateLimit?: string;
}): Promise<CreateApiKeyResponse> {
  return customInstance<CreateApiKeyResponse>({
    url: "/api-keys",
    method: "POST",
    data,
  });
}

async function revokeApiKey(keyId: string): Promise<void> {
  return customInstance<void>({
    url: `/api-keys/${keyId}`,
    method: "DELETE",
  });
}

export default function ApiKeysPage() {
  const queryClient = useQueryClient();
  const [showCreateDialog, setShowCreateDialog] = React.useState(false);
  const [showKeyDialog, setShowKeyDialog] = React.useState(false);
  const [newKey, setNewKey] = React.useState<string | null>(null);
  const [showKey, setShowKey] = React.useState(false);
  const [formData, setFormData] = React.useState({
    name: "",
    expiresInDays: "90",
    rateLimit: "1000",
  });

  // Fetch keys
  const { data: keys = [], isLoading } = useQuery({
    queryKey: ["api-keys"],
    queryFn: getApiKeys,
  });

  // Create mutation
  const createMutation = useMutation({
    mutationFn: createApiKey,
    onSuccess: (data) => {
      setNewKey(data.key);
      setShowCreateDialog(false);
      setShowKeyDialog(true);
      queryClient.invalidateQueries({ queryKey: ["api-keys"] });
      setFormData({ name: "", expiresInDays: "90", rateLimit: "1000" });
    },
    onError: () => {
      toast.error("Failed to create API key");
    },
  });

  // Revoke mutation
  const revokeMutation = useMutation({
    mutationFn: revokeApiKey,
    onSuccess: () => {
      toast.success("API key revoked");
      queryClient.invalidateQueries({ queryKey: ["api-keys"] });
    },
    onError: () => {
      toast.error("Failed to revoke API key");
    },
  });

  const handleCreate = () => {
    if (!formData.name.trim()) {
      toast.error("Please enter a name for the API key");
      return;
    }

    createMutation.mutate({
      name: formData.name,
      expiresInDays: parseInt(formData.expiresInDays),
      rateLimit: formData.rateLimit,
      permissions: ["read", "write"],
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6 max-w-5xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/dashboard/settings">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">API Keys</h1>
              <p className="text-muted-foreground">
                Manage API keys for ERP integration
              </p>
            </div>
          </div>
          <Button onClick={() => setShowCreateDialog(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Generate New Key
          </Button>
        </div>

        {/* Warning Banner */}
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="pt-6">
            <div className="flex gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-amber-800">Keep your API keys secure</p>
                <p className="text-sm text-amber-700">
                  API keys grant full access to your invoice data. Never share them publicly
                  or commit them to version control. Rotate keys regularly.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* API Keys Table */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Key className="h-5 w-5" />
              Active API Keys
            </CardTitle>
            <CardDescription>
              Keys used for programmatic access to the TaxBridge API
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : keys.length === 0 ? (
              <div className="text-center py-8">
                <Key className="h-12 w-12 mx-auto text-muted-foreground/50 mb-3" />
                <p className="text-muted-foreground">No API keys yet</p>
                <p className="text-sm text-muted-foreground/70">
                  Generate a key to enable ERP integration
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Key</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Rate Limit</TableHead>
                    <TableHead>Last Used</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead className="w-[80px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {keys.map((key) => (
                    <TableRow key={key.id}>
                      <TableCell className="font-medium">{key.name}</TableCell>
                      <TableCell>
                        <code className="bg-slate-100 px-2 py-1 rounded text-sm">
                          {key.keyPrefix}...
                        </code>
                      </TableCell>
                      <TableCell>
                        {key.isActive ? (
                          <Badge
                            variant="outline"
                            className="bg-green-100 text-green-700 border-green-200"
                          >
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Active
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-red-100 text-red-700 border-red-200"
                          >
                            Revoked
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>{key.rateLimit}/hr</TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {key.lastUsedAt
                          ? formatDistanceToNow(new Date(key.lastUsedAt), {
                              addSuffix: true,
                            })
                          : "Never"}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {key.expiresAt
                          ? format(new Date(key.expiresAt), "MMM dd, yyyy")
                          : "Never"}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => revokeMutation.mutate(key.id)}
                          disabled={!key.isActive || revokeMutation.isPending}
                          title="Revoke key"
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Usage Example */}
        <Card>
          <CardHeader>
            <CardTitle>API Usage</CardTitle>
            <CardDescription>
              Use your API key to authenticate requests
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="bg-slate-900 rounded-lg p-4 text-slate-50 font-mono text-sm overflow-x-auto">
              <pre>{`curl -X GET "https://api.taxbridge.ph/invoices" \\
  -H "Authorization: Bearer txb_your_api_key_here" \\
  -H "Content-Type: application/json"`}</pre>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Create Key Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate New API Key</DialogTitle>
            <DialogDescription>
              Create a new API key for ERP integration. The key will only be shown once.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Key Name</Label>
              <Input
                value={formData.name}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="e.g., Production ERP"
              />
            </div>
            <div className="space-y-2">
              <Label>Expiration</Label>
              <Select
                value={formData.expiresInDays}
                onValueChange={(value) =>
                  setFormData((prev) => ({ ...prev, expiresInDays: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 days</SelectItem>
                  <SelectItem value="90">90 days</SelectItem>
                  <SelectItem value="180">180 days</SelectItem>
                  <SelectItem value="365">1 year</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Rate Limit (requests/hour)</Label>
              <Select
                value={formData.rateLimit}
                onValueChange={(value) =>
                  setFormData((prev) => ({ ...prev, rateLimit: value }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="100">100/hr</SelectItem>
                  <SelectItem value="500">500/hr</SelectItem>
                  <SelectItem value="1000">1,000/hr</SelectItem>
                  <SelectItem value="5000">5,000/hr</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={createMutation.isPending}
            >
              {createMutation.isPending && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              Generate Key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Show Key Dialog */}
      <Dialog open={showKeyDialog} onOpenChange={setShowKeyDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-green-600" />
              API Key Generated
            </DialogTitle>
            <DialogDescription>
              Copy your API key now. You won't be able to see it again.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="relative">
              <Input
                type={showKey ? "text" : "password"}
                value={newKey || ""}
                readOnly
                className="font-mono pr-20"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setShowKey(!showKey)}
                >
                  {showKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => newKey && copyToClipboard(newKey)}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="mt-4 p-3 bg-amber-50 rounded-lg border border-amber-200">
              <p className="text-sm text-amber-800">
                <AlertTriangle className="h-4 w-4 inline mr-1" />
                Make sure to copy this key. For security reasons, we cannot show it again.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setShowKeyDialog(false)}>
              I've Copied the Key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

