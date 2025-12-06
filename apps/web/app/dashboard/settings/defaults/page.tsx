"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft,
  Settings2,
  Save,
  Loader2,
  FileText,
  Building,
  Receipt,
  Zap,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { customInstance } from "@/lib/axios";

// Types
interface TenantSettings {
  defaultBranchCode?: string;
  defaultTaxCode: string;
  bulkmqConcurrencyLimit: number;
  defaultSellerTin?: string;
  defaultSellerName?: string;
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

export default function DefaultValuesPage() {
  const queryClient = useQueryClient();
  const [formData, setFormData] = React.useState({
    defaultBranchCode: "",
    defaultTaxCode: "V01",
    bulkmqConcurrencyLimit: 10,
    defaultSellerTin: "",
    defaultSellerName: "",
  });
  const [isDirty, setIsDirty] = React.useState(false);

  // Fetch settings
  const { data: settings, isLoading } = useQuery({
    queryKey: ["tenant-settings"],
    queryFn: getTenantSettings,
  });

  // Initialize form
  React.useEffect(() => {
    if (settings) {
      setFormData({
        defaultBranchCode: settings.defaultBranchCode || "",
        defaultTaxCode: settings.defaultTaxCode || "V01",
        bulkmqConcurrencyLimit: settings.bulkmqConcurrencyLimit || 10,
        defaultSellerTin: settings.defaultSellerTin || "",
        defaultSellerName: settings.defaultSellerName || "",
      });
    }
  }, [settings]);

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: updateTenantSettings,
    onSuccess: () => {
      toast.success("Default values saved");
      queryClient.invalidateQueries({ queryKey: ["tenant-settings"] });
      setIsDirty(false);
    },
    onError: () => {
      toast.error("Failed to save settings");
    },
  });

  const handleChange = (field: string, value: string | number) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setIsDirty(true);
  };

  const handleSave = () => {
    updateMutation.mutate(formData);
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
              <h1 className="text-3xl font-bold tracking-tight">Default Values</h1>
              <p className="text-muted-foreground">
                Configure pre-filled values for faster invoice entry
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
            Save Defaults
          </Button>
        </div>

        {/* Seller Defaults */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building className="h-5 w-5" />
              Seller Defaults
            </CardTitle>
            <CardDescription>
              These values will be pre-filled when creating new invoices
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Default Seller TIN</Label>
                <Input
                  value={formData.defaultSellerTin}
                  onChange={(e) => handleChange("defaultSellerTin", e.target.value)}
                  placeholder="123456789012"
                  maxLength={12}
                />
                <p className="text-xs text-muted-foreground">
                  Your organization's TIN will be pre-filled on new invoices
                </p>
              </div>
              <div className="space-y-2">
                <Label>Default Seller Name</Label>
                <Input
                  value={formData.defaultSellerName}
                  onChange={(e) => handleChange("defaultSellerName", e.target.value)}
                  placeholder="Your Company Name"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Default Branch Code</Label>
              <Input
                value={formData.defaultBranchCode}
                onChange={(e) => handleChange("defaultBranchCode", e.target.value)}
                placeholder="000 (Head Office)"
                maxLength={10}
              />
              <p className="text-xs text-muted-foreground">
                Branch code for BIR identification (000 = Head Office)
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Tax Defaults */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              Tax Defaults
            </CardTitle>
            <CardDescription>
              Default tax treatment for new invoices
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Default Tax Code</Label>
              <Select
                value={formData.defaultTaxCode}
                onValueChange={(value) => handleChange("defaultTaxCode", value)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="V01">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded">
                        V01
                      </span>
                      <span>Vatable (12% VAT)</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="V02">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded">
                        V02
                      </span>
                      <span>Zero-rated (0% VAT)</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="E01">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                        E01
                      </span>
                      <span>VAT Exempt</span>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                This tax code will be selected by default for new line items
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Performance Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5" />
              Performance Settings
            </CardTitle>
            <CardDescription>
              Configure processing performance
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Queue Concurrency Limit</Label>
              <Input
                type="number"
                min={1}
                max={100}
                value={formData.bulkmqConcurrencyLimit}
                onChange={(e) =>
                  handleChange("bulkmqConcurrencyLimit", parseInt(e.target.value) || 10)
                }
              />
              <p className="text-xs text-muted-foreground">
                Number of invoices to process simultaneously (1-100). Higher values process
                faster but may increase API rate limiting.
              </p>
            </div>

            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-800">
                <strong>Recommended:</strong> Start with 10 concurrent jobs. Increase if
                you have high volume and experience no rate limiting issues.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Preview */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Preview
            </CardTitle>
            <CardDescription>
              How new invoices will be pre-filled
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="p-4 bg-slate-50 rounded-lg font-mono text-sm space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Seller TIN:</span>
                <span>{formData.defaultSellerTin || "(not set)"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Seller Name:</span>
                <span>{formData.defaultSellerName || "(not set)"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Branch Code:</span>
                <span>{formData.defaultBranchCode || "000"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tax Code:</span>
                <span>{formData.defaultTaxCode}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

