"use client";

import * as React from "react";
import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  useGetSigningKeys,
  usePatchSigningKeysIdActivate,
  usePatchSigningKeysIdRevoke,
} from "@/api/generated/signing-keys/signing-keys";
import type { SigningKey } from "@/api/generated/taxBridgePHAPI.schemas";
import { KeyUploadDialog } from "@/components/key-upload-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Clock, CheckCircle2, XCircle, Key as KeyIcon } from "lucide-react";
import { customInstance } from "@/lib/axios";

// Use the generated type

// Helper to get status badge
function getStatusBadge(status: string) {
  switch (status) {
    case "VALID":
      return <Badge variant="success">Active</Badge>;
    case "PENDING":
      return <Badge variant="warning">Pending</Badge>;
    case "INVALID":
      return <Badge variant="error">Invalid</Badge>;
    default:
      return <Badge>{status}</Badge>;
  }
}

// Helper to check if key is expired
function isExpired(key: SigningKey): boolean {
  if (!key.validTo) return false;
  return new Date(key.validTo) < new Date();
}

// Helper to check if key is active
function isActive(key: SigningKey): boolean {
  if (key.validationStatus !== "VALID") return false;
  if (isExpired(key)) return false;
  if (!key.validFrom) return false;
  return new Date(key.validFrom) <= new Date();
}

export default function KeysPage() {
  const [uploadDialogOpen, setUploadDialogOpen] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<"list" | "timeline">("list");
  const queryClient = useQueryClient();

  // Fetch keys using the generated hook
  const { data: keys = [], isLoading, error } = useGetSigningKeys({
    query: {},
  }) as { data: SigningKey[]; isLoading: boolean; error: unknown };

  // Activate mutation
  const activateMutation = usePatchSigningKeysIdActivate();

  // Revoke mutation
  const revokeMutation = usePatchSigningKeysIdRevoke();

  const handleActivate = async (keyId: string) => {
    try {
      await activateMutation.mutateAsync({
        id: keyId,
        data: {},
      });
      queryClient.invalidateQueries({ queryKey: ["/signing-keys"] });
    } catch (err) {
      console.error("Failed to activate key:", err);
    }
  };

  const handleRevoke = async (keyId: string) => {
    try {
      await revokeMutation.mutateAsync({
        id: keyId,
      });
      queryClient.invalidateQueries({ queryKey: ["/signing-keys"] });
    } catch (err) {
      console.error("Failed to revoke key:", err);
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center">Loading keys...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-red-600">Error loading keys: {String(error)}</div>
      </div>
    );
  }

  // Sort keys by creation date (newest first for timeline)
  const sortedKeys = React.useMemo(() => {
    return [...keys].sort((a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA; // Newest first
    });
  }, [keys]);

  return (
    <div className="container mx-auto p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">Signing Keys</h1>
          <p className="text-gray-600 mt-1">Manage your JWS signing keys for BIR EIS compliance</p>
        </div>
        <Button onClick={() => setUploadDialogOpen(true)}>Upload New Key</Button>
      </div>

      <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as "list" | "timeline")} className="space-y-6">
        <TabsList>
          <TabsTrigger value="list">List View</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="space-y-4">
          <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Key ID (kid)
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Fingerprint
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Valid From
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Valid To
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {keys.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-4 text-center text-gray-500">
                  No signing keys found. Upload your first key to get started.
                </td>
              </tr>
            ) : (
              keys.map((key: SigningKey) => (
                <tr key={key.id} className={isExpired(key) ? "opacity-50" : ""}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-mono">
                    {key.kid}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-mono">
                    {key.fingerprint}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {key.validFrom ? new Date(key.validFrom).toLocaleDateString() : "-"}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {key.validTo ? new Date(key.validTo).toLocaleDateString() : "-"}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {getStatusBadge(key.validationStatus)}
                    {isExpired(key) && (
                      <Badge variant="error" className="ml-2">
                        Expired
                      </Badge>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm space-x-2">
                    {!isActive(key) && key.validationStatus === "VALID" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleActivate(key.id)}
                        disabled={activateMutation.isPending}
                      >
                        Activate
                      </Button>
                    )}
                    {isActive(key) && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleRevoke(key.id)}
                        disabled={revokeMutation.isPending}
                      >
                        Revoke
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
          </div>
        </TabsContent>

        <TabsContent value="timeline" className="space-y-4">
          <div className="space-y-4">
            {sortedKeys.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-gray-500">
                  No signing keys found. Upload your first key to get started.
                </CardContent>
              </Card>
            ) : (
              sortedKeys.map((key: SigningKey, index: number) => {
                const isActiveKey = isActive(key);
                const isExpiredKey = isExpired(key);
                const isDeprecated = key.validationStatus === "VALID" && !isActiveKey && !isExpiredKey;
                
                return (
                  <Card key={key.id} className={`relative ${isActiveKey ? "border-green-500 border-2" : ""}`}>
                    <CardContent className="p-6">
                      <div className="flex items-start gap-4">
                        {/* Timeline indicator */}
                        <div className="flex flex-col items-center">
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center rounded-full ${
                            isActiveKey 
                              ? "bg-green-100 text-green-600" 
                              : isExpiredKey
                                ? "bg-red-100 text-red-600"
                                : "bg-gray-100 text-gray-600"
                          }`}>
                            {isActiveKey ? (
                              <CheckCircle2 className="h-6 w-6" />
                            ) : isExpiredKey ? (
                              <XCircle className="h-6 w-6" />
                            ) : (
                              <KeyIcon className="h-6 w-6" />
                            )}
                          </div>
                          {index < sortedKeys.length - 1 && (
                            <div className="w-0.5 h-full bg-gray-200 mt-2" />
                          )}
                        </div>

                        {/* Key details */}
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-2">
                            <div>
                              <h3 className="font-semibold text-lg font-mono">{key.kid}</h3>
                              <p className="text-sm text-gray-500 font-mono">{key.fingerprint}</p>
                            </div>
                            <div className="flex gap-2">
                              {isActiveKey && (
                                <Badge className="bg-green-100 text-green-700 border-green-300">
                                  Active
                                </Badge>
                              )}
                              {isDeprecated && (
                                <Badge variant="secondary">Deprecated</Badge>
                              )}
                              {isExpiredKey && (
                                <Badge variant="destructive">Expired</Badge>
                              )}
                              {getStatusBadge(key.validationStatus)}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4 mt-4 text-sm">
                            <div>
                              <div className="text-gray-500 flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                Valid From
                              </div>
                              <div className="font-medium">
                                {key.validFrom ? new Date(key.validFrom).toLocaleDateString() : "Not set"}
                              </div>
                            </div>
                            <div>
                              <div className="text-gray-500 flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                Valid To
                              </div>
                              <div className="font-medium">
                                {key.validTo ? new Date(key.validTo).toLocaleDateString() : "No expiration"}
                              </div>
                            </div>
                          </div>

                          {key.createdAt && (
                            <div className="text-xs text-gray-400 mt-2">
                              Created: {new Date(key.createdAt).toLocaleString()}
                            </div>
                          )}

                          <div className="flex gap-2 mt-4">
                            {!isActiveKey && key.validationStatus === "VALID" && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleActivate(key.id)}
                                disabled={activateMutation.isPending}
                              >
                                Activate
                              </Button>
                            )}
                            {isActiveKey && (
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => handleRevoke(key.id)}
                                disabled={revokeMutation.isPending}
                              >
                                Revoke
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </TabsContent>
      </Tabs>

      <KeyUploadDialog
        open={uploadDialogOpen}
        onOpenChange={setUploadDialogOpen}
      />
    </div>
  );
}

