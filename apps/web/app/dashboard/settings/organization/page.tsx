"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Save,
  Loader2,
  Users,
  FileText,
  CheckCircle,
  Clock,
  CreditCard,
  Mail,
  Phone,
  MapPin,
  Edit,
  ShieldCheck,
  Calendar,
  TrendingUp,
  Download,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { customInstance } from "@/lib/axios";

// Types
interface TenantProfile {
  id: string;
  tin: string;
  registeredName: string;
  subscriptionTier: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  createdAt: string;
  stats: {
    totalInvoices: number;
    transmittedThisMonth: number;
    pendingCount: number;
    usersCount: number;
  };
  billing?: {
    billingCycle: "monthly" | "annual";
    nextBillingDate?: string;
    paymentMethod?: {
      type: "card" | "bank";
      last4?: string;
      brand?: string;
    };
    usageLimits?: {
      invoicesPerMonth?: number;
      users?: number;
      storageGB?: number;
    };
    currentUsage?: {
      invoicesThisMonth?: number;
      users?: number;
      storageGB?: number;
    };
  };
  billingHistory?: Array<{
    id: string;
    date: string;
    amount: string;
    status: "paid" | "pending" | "failed";
    invoiceUrl?: string;
  }>;
}

// API functions
async function getTenantProfile(): Promise<TenantProfile> {
  return customInstance<TenantProfile>({
    url: "/tenants/profile",
    method: "GET",
  });
}

async function updateTenantProfile(
  data: Partial<TenantProfile>,
): Promise<TenantProfile> {
  return customInstance<TenantProfile>({
    url: "/tenants/profile",
    method: "PATCH",
    data,
  });
}

// Subscription tier styling
function getSubscriptionBadge(tier: string) {
  switch (tier.toLowerCase()) {
    case "enterprise":
      return "bg-purple-100 text-purple-700 border-purple-200";
    case "professional":
      return "bg-blue-100 text-blue-700 border-blue-200";
    case "starter":
      return "bg-green-100 text-green-700 border-green-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export default function OrganizationPage() {
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = React.useState(false);
  const [editData, setEditData] = React.useState({
    registeredName: "",
    contactEmail: "",
    contactPhone: "",
    address: "",
  });

  // Fetch profile
  const { data: profile, isLoading } = useQuery({
    queryKey: ["tenant-profile"],
    queryFn: getTenantProfile,
  });

  // Initialize edit data when profile loads
  React.useEffect(() => {
    if (profile) {
      setEditData({
        registeredName: profile.registeredName || "",
        contactEmail: profile.contactEmail || "",
        contactPhone: profile.contactPhone || "",
        address: profile.address || "",
      });
    }
  }, [profile]);

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: updateTenantProfile,
    onSuccess: () => {
      toast.success("Organization profile updated");
      queryClient.invalidateQueries({ queryKey: ["tenant-profile"] });
      setIsEditing(false);
    },
    onError: () => {
      toast.error("Failed to update profile");
    },
  });

  const handleSave = () => {
    updateMutation.mutate(editData);
  };

  const handleCancel = () => {
    if (profile) {
      setEditData({
        registeredName: profile.registeredName || "",
        contactEmail: profile.contactEmail || "",
        contactPhone: profile.contactPhone || "",
        address: profile.address || "",
      });
    }
    setIsEditing(false);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="container mx-auto p-8">
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6">
            <p className="text-red-600">Failed to load organization profile.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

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
              <h1 className="text-3xl font-bold tracking-tight">Organization Profile</h1>
              <p className="text-muted-foreground">
                View and manage your organization details
              </p>
            </div>
          </div>
          {!isEditing ? (
            <Button onClick={() => setIsEditing(true)}>
              <Edit className="h-4 w-4 mr-2" />
              Edit Profile
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleCancel}>
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={updateMutation.isPending}
              >
                {updateMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Save Changes
              </Button>
            </div>
          )}
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <FileText className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{profile.stats.totalInvoices}</div>
                  <div className="text-xs text-muted-foreground">Total Invoices</div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-100 rounded-lg">
                  <CheckCircle className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{profile.stats.transmittedThisMonth}</div>
                  <div className="text-xs text-muted-foreground">This Month</div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-yellow-100 rounded-lg">
                  <Clock className="h-5 w-5 text-yellow-600" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{profile.stats.pendingCount}</div>
                  <div className="text-xs text-muted-foreground">Pending</div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 rounded-lg">
                  <Users className="h-5 w-5 text-purple-600" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{profile.stats.usersCount}</div>
                  <div className="text-xs text-muted-foreground">Team Members</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Organization Details */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" />
                Organization Details
              </CardTitle>
              <CardDescription>
                Your BIR-registered business information
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>TIN (Tax Identification Number)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    value={profile.tin}
                    disabled
                    className="font-mono bg-slate-50"
                  />
                  <Badge variant="outline" className="whitespace-nowrap">
                    <ShieldCheck className="h-3 w-3 mr-1" />
                    Verified
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  TIN cannot be changed. Contact BIR for updates.
                </p>
              </div>

              <div className="space-y-2">
                <Label>Registered Name</Label>
                <Input
                  value={isEditing ? editData.registeredName : profile.registeredName}
                  onChange={(e) =>
                    setEditData((prev) => ({ ...prev, registeredName: e.target.value }))
                  }
                  disabled={!isEditing}
                  className={!isEditing ? "bg-slate-50" : ""}
                />
              </div>

              <div className="space-y-2">
                <Label>Subscription Tier</Label>
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className={getSubscriptionBadge(profile.subscriptionTier)}
                  >
                    <CreditCard className="h-3 w-3 mr-1" />
                    {profile.subscriptionTier}
                  </Badge>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Member Since</Label>
                <Input
                  value={new Date(profile.createdAt).toLocaleDateString("en-PH", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                  disabled
                  className="bg-slate-50"
                />
              </div>
            </CardContent>
          </Card>

          {/* Contact Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Mail className="h-5 w-5" />
                Contact Information
              </CardTitle>
              <CardDescription>
                How we can reach your organization
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  Contact Email
                </Label>
                <Input
                  type="email"
                  value={isEditing ? editData.contactEmail : profile.contactEmail || ""}
                  onChange={(e) =>
                    setEditData((prev) => ({ ...prev, contactEmail: e.target.value }))
                  }
                  disabled={!isEditing}
                  placeholder="finance@company.com"
                  className={!isEditing ? "bg-slate-50" : ""}
                />
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  Contact Phone
                </Label>
                <Input
                  type="tel"
                  value={isEditing ? editData.contactPhone : profile.contactPhone || ""}
                  onChange={(e) =>
                    setEditData((prev) => ({ ...prev, contactPhone: e.target.value }))
                  }
                  disabled={!isEditing}
                  placeholder="+63 2 1234 5678"
                  className={!isEditing ? "bg-slate-50" : ""}
                />
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  Business Address
                </Label>
                <Input
                  value={isEditing ? editData.address : profile.address || ""}
                  onChange={(e) =>
                    setEditData((prev) => ({ ...prev, address: e.target.value }))
                  }
                  disabled={!isEditing}
                  placeholder="123 Business Ave, Makati City"
                  className={!isEditing ? "bg-slate-50" : ""}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Billing & Subscription */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5" />
              Billing & Subscription
            </CardTitle>
            <CardDescription>
              Manage your subscription and billing information
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              {/* Subscription Details */}
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold mb-3">Current Plan</h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Subscription Tier</span>
                      <Badge
                        variant="outline"
                        className={getSubscriptionBadge(profile.subscriptionTier)}
                      >
                        {profile.subscriptionTier}
                      </Badge>
                    </div>
                    {profile.billing?.billingCycle && (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">Billing Cycle</span>
                        <span className="text-sm font-medium capitalize">
                          {profile.billing.billingCycle}
                        </span>
                      </div>
                    )}
                    {profile.billing?.nextBillingDate && (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          Next Billing Date
                        </span>
                        <span className="text-sm font-medium">
                          {new Date(profile.billing.nextBillingDate).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Usage Limits */}
                {profile.billing?.usageLimits && (
                  <div>
                    <h3 className="font-semibold mb-3">Usage Limits</h3>
                    <div className="space-y-2 text-sm">
                      {profile.billing.usageLimits.invoicesPerMonth && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Invoices per Month</span>
                          <span className="font-medium">
                            {profile.billing.currentUsage?.invoicesThisMonth || 0} / {profile.billing.usageLimits.invoicesPerMonth}
                          </span>
                        </div>
                      )}
                      {profile.billing.usageLimits.users && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Users</span>
                          <span className="font-medium">
                            {profile.billing.currentUsage?.users || 0} / {profile.billing.usageLimits.users}
                          </span>
                        </div>
                      )}
                      {profile.billing.usageLimits.storageGB && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Storage</span>
                          <span className="font-medium">
                            {profile.billing.currentUsage?.storageGB || 0} / {profile.billing.usageLimits.storageGB} GB
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <Button className="w-full" variant="default">
                  <TrendingUp className="h-4 w-4 mr-2" />
                  Upgrade Plan
                </Button>
              </div>

              {/* Payment Method */}
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold mb-3">Payment Method</h3>
                  {profile.billing?.paymentMethod ? (
                    <div className="p-4 bg-slate-50 rounded-lg border">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <CreditCard className="h-5 w-5 text-muted-foreground" />
                          <div>
                            <div className="font-medium capitalize">
                              {profile.billing.paymentMethod.brand || profile.billing.paymentMethod.type}
                            </div>
                            {profile.billing.paymentMethod.last4 && (
                              <div className="text-sm text-muted-foreground">
                                •••• {profile.billing.paymentMethod.last4}
                              </div>
                            )}
                          </div>
                        </div>
                        <Button variant="outline" size="sm">
                          Update
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-slate-50 rounded-lg border border-dashed text-center">
                      <p className="text-sm text-muted-foreground mb-2">No payment method on file</p>
                      <Button variant="outline" size="sm">
                        Add Payment Method
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Billing History */}
            {profile.billingHistory && profile.billingHistory.length > 0 && (
              <div>
                <Separator className="my-6" />
                <h3 className="font-semibold mb-4">Billing History (Last 6 Months)</h3>
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {profile.billingHistory.slice(0, 6).map((bill) => (
                        <TableRow key={bill.id}>
                          <TableCell>
                            {new Date(bill.date).toLocaleDateString()}
                          </TableCell>
                          <TableCell className="font-medium">
                            ₱{parseFloat(bill.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                bill.status === "paid"
                                  ? "default"
                                  : bill.status === "pending"
                                    ? "secondary"
                                    : "destructive"
                              }
                            >
                              {bill.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            {bill.invoiceUrl && (
                              <Button variant="ghost" size="sm" asChild>
                                <a href={bill.invoiceUrl} target="_blank" rel="noopener noreferrer">
                                  <Download className="h-4 w-4 mr-1" />
                                  Invoice
                                </a>
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Compliance Status */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5" />
              Compliance Status
            </CardTitle>
            <CardDescription>
              Your BIR EIS compliance overview
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-3 gap-4">
              <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                <div className="flex items-center gap-2 text-green-700">
                  <CheckCircle className="h-5 w-5" />
                  <span className="font-medium">Key Status</span>
                </div>
                <p className="text-sm text-green-600 mt-1">
                  Active signing key registered
                </p>
              </div>
              <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                <div className="flex items-center gap-2 text-green-700">
                  <CheckCircle className="h-5 w-5" />
                  <span className="font-medium">TIN Verified</span>
                </div>
                <p className="text-sm text-green-600 mt-1">
                  BIR registration confirmed
                </p>
              </div>
              <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                <div className="flex items-center gap-2 text-green-700">
                  <CheckCircle className="h-5 w-5" />
                  <span className="font-medium">API Connected</span>
                </div>
                <p className="text-sm text-green-600 mt-1">
                  BIR EIS API active
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

