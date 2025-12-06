"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { ArrowLeft, Save, Loader2, Plus, Trash2 } from "lucide-react";
import Link from "next/link";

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
interface LineItem {
  description: string;
  quantity: number;
  unitPrice: string;
  taxCode: string;
  amount: string;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  sellerTin: string;
  sellerName: string;
  buyerTin: string;
  buyerName: string;
  totalAmount: string;
  vatAmount: string;
  netAmount: string;
  taxCode: string;
  branchCode?: string;
  items: LineItem[];
  status: string;
}

// API functions
async function getInvoice(id: string): Promise<Invoice> {
  return customInstance<Invoice>({
    url: `/invoices/${id}`,
    method: "GET",
  });
}

async function updateInvoice(
  id: string,
  data: Partial<Invoice>,
): Promise<Invoice> {
  return customInstance<Invoice>({
    url: `/invoices/${id}`,
    method: "PATCH",
    data,
  });
}

export default function EditInvoicePage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const invoiceId = params.id as string;

  // Form state
  const [formData, setFormData] = React.useState<Partial<Invoice>>({});
  const [items, setItems] = React.useState<LineItem[]>([]);
  const [isDirty, setIsDirty] = React.useState(false);

  // Fetch invoice
  const { data: invoice, isLoading, error } = useQuery({
    queryKey: ["invoice", invoiceId],
    queryFn: () => getInvoice(invoiceId),
  });

  // Initialize form when invoice loads
  React.useEffect(() => {
    if (invoice) {
      setFormData({
        invoiceNumber: invoice.invoiceNumber,
        issueDate: invoice.issueDate.split("T")[0],
        sellerTin: invoice.sellerTin,
        sellerName: invoice.sellerName,
        buyerTin: invoice.buyerTin,
        buyerName: invoice.buyerName,
        totalAmount: invoice.totalAmount,
        vatAmount: invoice.vatAmount,
        netAmount: invoice.netAmount,
        taxCode: invoice.taxCode,
        branchCode: invoice.branchCode || "",
      });
      setItems(invoice.items || []);
    }
  }, [invoice]);

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: (data: Partial<Invoice>) => updateInvoice(invoiceId, data),
    onSuccess: () => {
      toast.success("Invoice updated successfully");
      queryClient.invalidateQueries({ queryKey: ["invoice", invoiceId] });
      setIsDirty(false);
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || "Failed to update invoice");
    },
  });

  // Handle field change
  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setIsDirty(true);
  };

  // Calculate totals when items change
  const calculateTotals = React.useCallback(() => {
    const netAmount = items.reduce(
      (sum, item) => sum + parseFloat(item.amount || "0"),
      0,
    );
    const vatItems = items.filter(
      (item) => item.taxCode === "V01" || item.taxCode === "V02",
    );
    const vatAmount = vatItems.reduce(
      (sum, item) => sum + parseFloat(item.amount || "0") * 0.12,
      0,
    );
    const totalAmount = netAmount + vatAmount;

    setFormData((prev) => ({
      ...prev,
      netAmount: netAmount.toFixed(2),
      vatAmount: vatAmount.toFixed(2),
      totalAmount: totalAmount.toFixed(2),
    }));
  }, [items]);

  React.useEffect(() => {
    if (items.length > 0) {
      calculateTotals();
    }
  }, [items, calculateTotals]);

  // Handle item change
  const handleItemChange = (
    index: number,
    field: keyof LineItem,
    value: string | number,
  ) => {
    setItems((prev) => {
      const newItems = [...prev];
      newItems[index] = { ...newItems[index], [field]: value };

      // Recalculate amount if quantity or unit price changed
      if (field === "quantity" || field === "unitPrice") {
        const qty = field === "quantity" ? Number(value) : newItems[index].quantity;
        const price =
          field === "unitPrice"
            ? parseFloat(value as string)
            : parseFloat(newItems[index].unitPrice);
        newItems[index].amount = (qty * price).toFixed(2);
      }

      return newItems;
    });
    setIsDirty(true);
  };

  // Add new item
  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        description: "",
        quantity: 1,
        unitPrice: "0.00",
        taxCode: "V01",
        amount: "0.00",
      },
    ]);
    setIsDirty(true);
  };

  // Remove item
  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
    setIsDirty(true);
  };

  // Handle save
  const handleSave = () => {
    updateMutation.mutate({
      ...formData,
      items,
    });
  };

  // Check if can edit
  const canEdit = invoice?.status === "DRAFT";

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="container mx-auto p-8">
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6">
            <p className="text-red-600">
              Failed to load invoice. It may not exist or you don't have access.
            </p>
            <Link href="/dashboard/invoices">
              <Button variant="outline" className="mt-4">
                Back to Invoices
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="container mx-auto p-8">
        <Card className="border-yellow-200 bg-yellow-50">
          <CardContent className="pt-6">
            <p className="text-yellow-700">
              This invoice cannot be edited because it has status:{" "}
              <strong>{invoice.status}</strong>. Only DRAFT invoices can be
              edited.
            </p>
            <Link href={`/dashboard/invoices/${invoiceId}`}>
              <Button variant="outline" className="mt-4">
                View Invoice
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href={`/dashboard/invoices/${invoiceId}`}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Edit Invoice</h1>
              <p className="text-muted-foreground">
                Invoice #{invoice.invoiceNumber}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => router.push(`/dashboard/invoices/${invoiceId}`)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={!isDirty || updateMutation.isPending}
            >
              {updateMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Changes
            </Button>
          </div>
        </div>

        {/* Seller & Buyer Info */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Seller Card */}
          <Card>
            <CardHeader>
              <CardTitle>Seller Information</CardTitle>
              <CardDescription>Your business details</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Seller TIN</Label>
                <Input
                  value={formData.sellerTin || ""}
                  onChange={(e) => handleChange("sellerTin", e.target.value)}
                  placeholder="123456789012"
                  maxLength={12}
                />
              </div>
              <div className="space-y-2">
                <Label>Seller Name</Label>
                <Input
                  value={formData.sellerName || ""}
                  onChange={(e) => handleChange("sellerName", e.target.value)}
                  placeholder="Company Name"
                />
              </div>
              <div className="space-y-2">
                <Label>Branch Code (Optional)</Label>
                <Input
                  value={formData.branchCode || ""}
                  onChange={(e) => handleChange("branchCode", e.target.value)}
                  placeholder="000"
                />
              </div>
            </CardContent>
          </Card>

          {/* Buyer Card */}
          <Card>
            <CardHeader>
              <CardTitle>Buyer Information</CardTitle>
              <CardDescription>Customer details</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Buyer TIN</Label>
                <Input
                  value={formData.buyerTin || ""}
                  onChange={(e) => handleChange("buyerTin", e.target.value)}
                  placeholder="123456789012"
                  maxLength={12}
                />
              </div>
              <div className="space-y-2">
                <Label>Buyer Name</Label>
                <Input
                  value={formData.buyerName || ""}
                  onChange={(e) => handleChange("buyerName", e.target.value)}
                  placeholder="Customer Name"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Invoice Details */}
        <Card>
          <CardHeader>
            <CardTitle>Invoice Details</CardTitle>
            <CardDescription>Basic invoice information</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Invoice Number</Label>
                <Input
                  value={formData.invoiceNumber || ""}
                  onChange={(e) => handleChange("invoiceNumber", e.target.value)}
                  placeholder="INV-001"
                />
              </div>
              <div className="space-y-2">
                <Label>Issue Date</Label>
                <Input
                  type="date"
                  value={formData.issueDate || ""}
                  onChange={(e) => handleChange("issueDate", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Tax Code</Label>
                <Select
                  value={formData.taxCode || "V01"}
                  onValueChange={(value) => handleChange("taxCode", value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="V01">V01 - Vatable 12%</SelectItem>
                    <SelectItem value="V02">V02 - Zero-rated</SelectItem>
                    <SelectItem value="E01">E01 - VAT Exempt</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Line Items */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Line Items</CardTitle>
              <CardDescription>Products or services included</CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={addItem}>
              <Plus className="h-4 w-4 mr-1" />
              Add Item
            </Button>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {items.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No items added yet. Click "Add Item" to add line items.
                </p>
              ) : (
                items.map((item, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-12 gap-2 items-end p-3 bg-slate-50 rounded-lg"
                  >
                    <div className="col-span-4 space-y-1">
                      <Label className="text-xs">Description</Label>
                      <Input
                        value={item.description}
                        onChange={(e) =>
                          handleItemChange(index, "description", e.target.value)
                        }
                        placeholder="Item description"
                      />
                    </div>
                    <div className="col-span-2 space-y-1">
                      <Label className="text-xs">Quantity</Label>
                      <Input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) =>
                          handleItemChange(index, "quantity", parseInt(e.target.value) || 1)
                        }
                      />
                    </div>
                    <div className="col-span-2 space-y-1">
                      <Label className="text-xs">Unit Price</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(e) =>
                          handleItemChange(index, "unitPrice", e.target.value)
                        }
                      />
                    </div>
                    <div className="col-span-2 space-y-1">
                      <Label className="text-xs">Tax Code</Label>
                      <Select
                        value={item.taxCode}
                        onValueChange={(value) =>
                          handleItemChange(index, "taxCode", value)
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="V01">V01</SelectItem>
                          <SelectItem value="V02">V02</SelectItem>
                          <SelectItem value="E01">E01</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-1 space-y-1">
                      <Label className="text-xs">Amount</Label>
                      <div className="h-10 flex items-center px-3 bg-white border rounded-md text-sm">
                        ₱{parseFloat(item.amount || "0").toLocaleString("en-PH", {
                          minimumFractionDigits: 2,
                        })}
                      </div>
                    </div>
                    <div className="col-span-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => removeItem(index)}
                        className="text-red-500 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Totals */}
            {items.length > 0 && (
              <div className="mt-6 flex justify-end">
                <div className="w-64 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Net Amount:</span>
                    <span>
                      ₱
                      {parseFloat(formData.netAmount || "0").toLocaleString(
                        "en-PH",
                        { minimumFractionDigits: 2 },
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">VAT (12%):</span>
                    <span>
                      ₱
                      {parseFloat(formData.vatAmount || "0").toLocaleString(
                        "en-PH",
                        { minimumFractionDigits: 2 },
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold border-t pt-2">
                    <span>Total:</span>
                    <span>
                      ₱
                      {parseFloat(formData.totalAmount || "0").toLocaleString(
                        "en-PH",
                        { minimumFractionDigits: 2 },
                      )}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

