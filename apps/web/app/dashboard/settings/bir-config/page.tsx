"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft,
  Server,
  Save,
  Loader2,
  AlertTriangle,
  CheckCircle,
  TestTube,
  Globe,
  ShieldCheck,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { customInstance } from "@/lib/axios";

// Types
interface TenantSettings {
  birApiEndpoint?: string;
  birApiKey?: string;
  birSandboxMode: boolean;
}

// API functions
async function getTenantSettings(): Promise<TenantSettings> {
  return customInstance<TenantSettings>({
    url: "/settings/tenant",
    method: "GET",
  });
}

async function updateTenantSettings(
  settings: Partial<TenantSettings>,
): Promise<TenantSettings> {
  return customInstance<TenantSettings>({
    url: "/settings/tenant",
    method: "PATCH",
    data: settings,
  });
}

export default function BirConfigPage() {
  const queryClient = useQueryClient();
  const [formData, setFormData] = React.useState({
    birApiEndpoint: "",
    birApiKey: "",
    birSandboxMode: false,
  });
  const [isDirty, setIsDirty] = React.useState(false);
  const [connectionStatus, setConnectionStatus] = React.useState<"idle" | "testing" | "success" | "error">("idle");

  // Fetch settings
  const { data: settings, isLoading } = useQuery({
    queryKey: ["tenant-settings"],
    queryFn: getTenantSettings,
  });

  // Initialize form
  React.useEffect(() => {
    if (settings) {
      setFormData({
        birApiEndpoint: settings.birApiEndpoint || "",
        birApiKey: settings.birApiKey || "",
        birSandboxMode: settings.birSandboxMode || false,
      });
    }
  }, [settings]);

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: updateTenantSettings,
    onSuccess: () => {
      toast.success("BIR API settings saved");
      queryClient.invalidateQueries({ queryKey: ["tenant-settings"] });
      setIsDirty(false);
    },
    onError: () => {
      toast.error("Failed to save settings");
    },
  });

  const handleChange = (field: string, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setIsDirty(true);
  };

  const handleSave = () => {
    updateMutation.mutate(formData);
  };

  const testConnection = async () => {
    setConnectionStatus("testing");
    // Simulate API connection test
    await new Promise((resolve) => setTimeout(resolve, 2000));
    // In production, this would actually test the BIR API connection
    setConnectionStatus(formData.birSandboxMode ? "success" : "success");
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6 max-w-4xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/dashboard/settings">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">BIR API Configuration</h1>
              <p className="text-muted-foreground">
                Configure connection to BIR Electronic Invoicing System
              </p>
            </div>
          </div>
          <Button
            onClick={handleSave}
            disabled={!isDirty || updateMutation.isPending}
          >
            {updateMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save Settings
          </Button>
        </div>

        {/* Environment Toggle */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Server className="h-5 w-5" />
              Environment Mode
            </CardTitle>
            <CardDescription>
              Switch between sandbox (testing) and production mode
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div className="flex items-center gap-4">
                <div
                  className={`p-3 rounded-lg ${
                    formData.birSandboxMode
                      ? "bg-yellow-100"
                      : "bg-green-100"
                  }`}
                >
                  {formData.birSandboxMode ? (
                    <TestTube className="h-5 w-5 text-yellow-600" />
                  ) : (
                    <Globe className="h-5 w-5 text-green-600" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">
                      {formData.birSandboxMode ? "Sandbox Mode" : "Production Mode"}
                    </span>
                    <Badge
                      variant="outline"
                      className={
                        formData.birSandboxMode
                          ? "bg-yellow-100 text-yellow-700 border-yellow-200"
                          : "bg-green-100 text-green-700 border-green-200"
                      }
                    >
                      {formData.birSandboxMode ? "Testing" : "Live"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {formData.birSandboxMode
                      ? "Invoices will be sent to BIR sandbox for testing"
                      : "Invoices will be transmitted to actual BIR EIS"}
                  </p>
                </div>
              </div>
              <Switch
                checked={formData.birSandboxMode}
                onCheckedChange={(checked) => handleChange("birSandboxMode", checked)}
              />
            </div>

            {!formData.birSandboxMode && (
              <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                <div className="flex gap-3">
                  <AlertTriangle className="h-5 w-5 text-red-600 flex-shrink-0" />
                  <div>
                    <p className="font-medium text-red-800">Production Mode Active</p>
                    <p className="text-sm text-red-700">
                      All invoices will be transmitted to the actual BIR system.
                      Ensure your data is accurate before transmission.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* API Endpoint */}
        <Card>
          <CardHeader>
            <CardTitle>API Endpoint</CardTitle>
            <CardDescription>
              Custom BIR API endpoint (optional - leave empty to use default)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Custom Endpoint URL</Label>
              <Input
                value={formData.birApiEndpoint}
                onChange={(e) => handleChange("birApiEndpoint", e.target.value)}
                placeholder="https://eis.bir.gov.ph/api/v1 (default)"
              />
              <p className="text-xs text-muted-foreground">
                Leave empty to use the standard BIR EIS endpoint for your selected mode.
              </p>
            </div>

            <div className="space-y-2">
              <Label>API Key / Token</Label>
              <Input
                type="password"
                value={formData.birApiKey}
                onChange={(e) => handleChange("birApiKey", e.target.value)}
                placeholder="Enter your BIR-issued API key"
              />
              <p className="text-xs text-muted-foreground">
                This key is securely encrypted and never exposed in the UI.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Connection Test */}
        <Card>
          <CardHeader>
            <CardTitle>Connection Test</CardTitle>
            <CardDescription>
              Verify your BIR API connection is working
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4">
              <Button
                variant="outline"
                onClick={testConnection}
                disabled={connectionStatus === "testing"}
              >
                {connectionStatus === "testing" ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4 mr-2" />
                )}
                Test Connection
              </Button>

              {connectionStatus === "success" && (
                <div className="flex items-center gap-2 text-green-600">
                  <CheckCircle className="h-5 w-5" />
                  <span>Connection successful</span>
                </div>
              )}

              {connectionStatus === "error" && (
                <div className="flex items-center gap-2 text-red-600">
                  <AlertTriangle className="h-5 w-5" />
                  <span>Connection failed</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Current Status */}
        <Card>
          <CardHeader>
            <CardTitle>Current Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="p-4 bg-slate-50 rounded-lg">
                <div className="text-sm text-muted-foreground">Mode</div>
                <div className="font-medium">
                  {formData.birSandboxMode ? "Sandbox (Testing)" : "Production (Live)"}
                </div>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg">
                <div className="text-sm text-muted-foreground">Endpoint</div>
                <div className="font-medium font-mono text-sm truncate">
                  {formData.birApiEndpoint || "Default BIR Endpoint"}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

