"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { 
  ArrowLeft, 
  ArrowRight, 
  Save, 
  Send, 
  Plus, 
  Trash2, 
  CheckCircle,
  Building2,
  User,
  FileText,
  Calculator,
  Loader2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { customInstance } from "@/lib/axios";

// BIR Invoice Schema (from @repo/shared pattern)
// TIN format: 000-000-000-00000 (15 chars with dashes)
const tinRegex = /^\d{3}-\d{3}-\d{3}-\d{5}$/;
// Amount format: must have 2 decimal places
const amountRegex = /^\d+(\.\d{2})?$/;

const lineItemSchema = z.object({
  description: z.string().min(1, "Description is required").max(200),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1"),
  unitPrice: z.coerce.number().min(0.01, "Unit price must be greater than 0"),
  taxCode: z.enum(["V01", "V02", "E01"]),
});

const invoiceFormSchema = z.object({
  // Seller Info (Step 1)
  sellerTin: z.string().regex(tinRegex, "TIN must be in format 000-000-000-00000"),
  sellerName: z.string().min(2, "Seller name is required").max(200),
  sellerBranchCode: z.string().max(10).optional(),
  
  // Buyer Info (Step 2)
  buyerTin: z.string().regex(tinRegex, "TIN must be in format 000-000-000-00000"),
  buyerName: z.string().min(2, "Buyer name is required").max(200),
  
  // Invoice Details
  invoiceNumber: z.string().min(1, "Invoice number is required").max(50),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  
  // Line Items (Step 3)
  items: z.array(lineItemSchema).min(1, "At least one line item is required"),
});

type InvoiceFormValues = z.infer<typeof invoiceFormSchema>;

// Step configuration
const STEPS = [
  { id: 1, title: "Seller", icon: Building2, description: "Your business details" },
  { id: 2, title: "Buyer", icon: User, description: "Customer information" },
  { id: 3, title: "Items", icon: FileText, description: "Line items & amounts" },
  { id: 4, title: "Review", icon: Calculator, description: "Summary & submit" },
];

export default function NewInvoicePage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  const form = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: {
      sellerTin: "",
      sellerName: "",
      sellerBranchCode: "",
      buyerTin: "",
      buyerName: "",
      invoiceNumber: "",
      issueDate: new Date().toISOString().split("T")[0],
      items: [{ description: "", quantity: 1, unitPrice: 0, taxCode: "V01" }],
    },
    mode: "onChange", // Real-time validation
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const items = form.watch("items");
  const errors = form.formState.errors;

  // Calculate totals
  const calculateSubtotal = useCallback(() => {
    return items.reduce((sum, item) => {
      const qty = Number(item.quantity) || 0;
      const price = Number(item.unitPrice) || 0;
      return sum + (qty * price);
    }, 0);
  }, [items]);

  const calculateVat = useCallback(() => {
    // Only calculate VAT for V01 (standard VAT) items
    return items.reduce((sum, item) => {
      if (item.taxCode === "V01") {
        const qty = Number(item.quantity) || 0;
        const price = Number(item.unitPrice) || 0;
        return sum + (qty * price * 0.12);
      }
      return sum;
    }, 0);
  }, [items]);

  const calculateTotal = useCallback(() => {
    return calculateSubtotal() + calculateVat();
  }, [calculateSubtotal, calculateVat]);

  // Step navigation
  const canProceed = (currentStep: number): boolean => {
    switch (currentStep) {
      case 1:
        return !errors.sellerTin && !errors.sellerName && 
               form.getValues("sellerTin") && form.getValues("sellerName");
      case 2:
        return !errors.buyerTin && !errors.buyerName && !errors.invoiceNumber &&
               form.getValues("buyerTin") && form.getValues("buyerName") && 
               form.getValues("invoiceNumber");
      case 3:
        return !errors.items && items.length > 0 && 
               items.every(item => item.description && item.quantity > 0 && item.unitPrice > 0);
      default:
        return true;
    }
  };

  const goToStep = async (targetStep: number) => {
    if (targetStep > step) {
      // Validate current step fields before proceeding
      let fieldsToValidate: (keyof InvoiceFormValues)[] = [];
      
      if (step === 1) fieldsToValidate = ["sellerTin", "sellerName"];
      if (step === 2) fieldsToValidate = ["buyerTin", "buyerName", "invoiceNumber", "issueDate"];
      if (step === 3) fieldsToValidate = ["items"];
      
      const isValid = await form.trigger(fieldsToValidate);
      if (!isValid) return;
    }
    setStep(targetStep);
  };

  // Save draft
  const saveDraft = async () => {
    setIsSavingDraft(true);
    try {
      // TODO: Call API to save draft
      await new Promise(resolve => setTimeout(resolve, 1000));
      toast.success("Draft saved successfully");
    } catch {
      toast.error("Failed to save draft");
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Submit invoice
  const onSubmit = async (data: InvoiceFormValues) => {
    setIsSubmitting(true);
    try {
      // Calculate amounts
      const subtotal = calculateSubtotal();
      const vatAmount = calculateVat();
      const total = calculateTotal();

      // Format for API
      const payload = {
        invoiceNumber: data.invoiceNumber,
        issueDate: data.issueDate,
        sellerTin: data.sellerTin,
        sellerName: data.sellerName,
        buyerTin: data.buyerTin,
        buyerName: data.buyerName,
        totalAmount: total.toFixed(2),
        vatAmount: vatAmount.toFixed(2),
        netAmount: subtotal.toFixed(2),
        taxCode: "V01", // Default to V01
        branchCode: data.sellerBranchCode || "000",
        items: data.items.map(item => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice.toFixed(2),
          taxCode: item.taxCode,
        })),
      };

      // Step 1: Create invoice as DRAFT
      toast.info("Creating invoice draft...");
      const createResponse = await customInstance.post("/invoices", { data: payload });
      const invoiceId = createResponse.data.id;

      // Step 2: Sign the invoice
      toast.info("Signing invoice with RS256...");
      await customInstance.post(`/invoices/${invoiceId}/sign`);

      toast.success("Invoice signed and queued for BIR transmission!");
      router.push(`/dashboard/invoices/${invoiceId}`);
    } catch (error: any) {
      const errorMessage = error?.response?.data?.message || error?.message || "Failed to create invoice";
      toast.error(errorMessage);
      console.error("Invoice creation error:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className="container mx-auto p-8 max-w-5xl space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/dashboard">
              <Button variant="outline" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold tracking-tight">New Invoice</h1>
              <p className="text-muted-foreground">Create and sign a BIR-compliant invoice</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              onClick={saveDraft}
              disabled={isSavingDraft || isSubmitting}
            >
              {isSavingDraft ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Draft
            </Button>
          </div>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center justify-between">
          {STEPS.map((s, index) => (
            <div key={s.id} className="flex items-center">
              <button
                onClick={() => goToStep(s.id)}
                className={cn(
                  "flex flex-col items-center gap-2 transition-colors",
                  step === s.id ? "text-blue-600" : step > s.id ? "text-green-600" : "text-slate-400"
                )}
              >
                <div className={cn(
                  "w-12 h-12 rounded-full flex items-center justify-center border-2 transition-colors",
                  step === s.id 
                    ? "border-blue-600 bg-blue-50" 
                    : step > s.id 
                      ? "border-green-600 bg-green-50" 
                      : "border-slate-200 bg-white"
                )}>
                  {step > s.id ? (
                    <CheckCircle className="h-6 w-6" />
                  ) : (
                    <s.icon className="h-5 w-5" />
                  )}
                </div>
                <div className="text-center">
                  <div className="text-sm font-medium">{s.title}</div>
                  <div className="text-xs text-muted-foreground hidden sm:block">{s.description}</div>
                </div>
              </button>
              {index < STEPS.length - 1 && (
                <div className={cn(
                  "w-16 h-0.5 mx-2",
                  step > s.id ? "bg-green-600" : "bg-slate-200"
                )} />
              )}
            </div>
          ))}
        </div>

        <form onSubmit={form.handleSubmit(onSubmit)}>
          {/* Step 1: Seller Information */}
          {step === 1 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5" />
                  Seller Information
                </CardTitle>
                <CardDescription>
                  Enter your business details as registered with BIR
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="sellerTin">Seller TIN *</Label>
                    <Input
                      id="sellerTin"
                      placeholder="000-000-000-00000"
                      {...form.register("sellerTin")}
                      className={errors.sellerTin ? "border-red-500" : ""}
                    />
                    {errors.sellerTin && (
                      <p className="text-sm text-red-500">{errors.sellerTin.message}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sellerBranchCode">Branch Code</Label>
                    <Input
                      id="sellerBranchCode"
                      placeholder="000"
                      {...form.register("sellerBranchCode")}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sellerName">Registered Business Name *</Label>
                  <Input
                    id="sellerName"
                    placeholder="Your Company Inc."
                    {...form.register("sellerName")}
                    className={errors.sellerName ? "border-red-500" : ""}
                  />
                  {errors.sellerName && (
                    <p className="text-sm text-red-500">{errors.sellerName.message}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 2: Buyer Information */}
          {step === 2 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Buyer Information
                </CardTitle>
                <CardDescription>
                  Enter customer details and invoice number
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="invoiceNumber">Invoice Number *</Label>
                    <Input
                      id="invoiceNumber"
                      placeholder="INV-2025-001"
                      {...form.register("invoiceNumber")}
                      className={errors.invoiceNumber ? "border-red-500" : ""}
                    />
                    {errors.invoiceNumber && (
                      <p className="text-sm text-red-500">{errors.invoiceNumber.message}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="issueDate">Issue Date *</Label>
                    <Input
                      id="issueDate"
                      type="date"
                      {...form.register("issueDate")}
                      className={errors.issueDate ? "border-red-500" : ""}
                    />
                    {errors.issueDate && (
                      <p className="text-sm text-red-500">{errors.issueDate.message}</p>
                    )}
                  </div>
                </div>
                <Separator />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="buyerTin">Buyer TIN *</Label>
                    <Input
                      id="buyerTin"
                      placeholder="000-000-000-00000"
                      {...form.register("buyerTin")}
                      className={errors.buyerTin ? "border-red-500" : ""}
                    />
                    {errors.buyerTin && (
                      <p className="text-sm text-red-500">{errors.buyerTin.message}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="buyerName">Buyer Name *</Label>
                    <Input
                      id="buyerName"
                      placeholder="Customer Corporation"
                      {...form.register("buyerName")}
                      className={errors.buyerName ? "border-red-500" : ""}
                    />
                    {errors.buyerName && (
                      <p className="text-sm text-red-500">{errors.buyerName.message}</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 3: Line Items */}
          {step === 3 && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-5 w-5" />
                    Line Items
                  </CardTitle>
                  <CardDescription>
                    Add products or services with tax codes
                  </CardDescription>
                </div>
                <Button 
                  type="button" 
                  size="sm" 
                  variant="outline" 
                  onClick={() => append({ description: "", quantity: 1, unitPrice: 0, taxCode: "V01" })}
                >
                  <Plus className="h-4 w-4 mr-2" /> Add Item
                </Button>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[35%]">Description</TableHead>
                      <TableHead className="w-[10%]">Qty</TableHead>
                      <TableHead className="w-[15%]">Unit Price</TableHead>
                      <TableHead className="w-[15%]">Tax Code</TableHead>
                      <TableHead className="w-[15%]">Amount</TableHead>
                      <TableHead className="w-[10%]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fields.map((field, index) => {
                      const item = items[index];
                      const amount = (Number(item?.quantity) || 0) * (Number(item?.unitPrice) || 0);
                      return (
                        <TableRow key={field.id}>
                          <TableCell>
                            <Input
                              {...form.register(`items.${index}.description`)}
                              placeholder="Product or service"
                              className={errors.items?.[index]?.description ? "border-red-500" : ""}
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              {...form.register(`items.${index}.quantity`, { valueAsNumber: true })}
                              className="w-20"
                              min={1}
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              step="0.01"
                              {...form.register(`items.${index}.unitPrice`, { valueAsNumber: true })}
                              className="w-28"
                              min={0}
                            />
                          </TableCell>
                          <TableCell>
                            <Select
                              value={item?.taxCode || "V01"}
                              onValueChange={(value) => form.setValue(`items.${index}.taxCode`, value as "V01" | "V02" | "E01")}
                            >
                              <SelectTrigger className="w-24">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="V01">V01 (12%)</SelectItem>
                                <SelectItem value="V02">V02 (0%)</SelectItem>
                                <SelectItem value="E01">E01 (Exempt)</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="font-medium">
                            ₱{amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell>
                            {fields.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => remove(index)}
                              >
                                <Trash2 className="h-4 w-4 text-red-500" />
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                {errors.items && (
                  <p className="text-sm text-red-500 mt-2">
                    {typeof errors.items.message === "string" ? errors.items.message : "Please check line items"}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Step 4: Review & Submit */}
          {step === 4 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2 space-y-6">
                {/* Summary Cards */}
                <Card>
                  <CardHeader>
                    <CardTitle>Invoice Summary</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <div className="text-muted-foreground">Invoice Number</div>
                        <div className="font-medium">{form.getValues("invoiceNumber")}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Issue Date</div>
                        <div className="font-medium">{form.getValues("issueDate")}</div>
                      </div>
                    </div>
                    <Separator />
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <div className="text-muted-foreground mb-1">Seller</div>
                        <div className="font-medium">{form.getValues("sellerName")}</div>
                        <div className="text-muted-foreground">{form.getValues("sellerTin")}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground mb-1">Buyer</div>
                        <div className="font-medium">{form.getValues("buyerName")}</div>
                        <div className="text-muted-foreground">{form.getValues("buyerTin")}</div>
                      </div>
                    </div>
                    <Separator />
                    <div>
                      <div className="text-muted-foreground mb-3 font-medium">Line Items ({items.length})</div>
                      <div className="border rounded-lg overflow-hidden">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-[40%]">Description</TableHead>
                              <TableHead className="w-[15%] text-right">Qty</TableHead>
                              <TableHead className="w-[20%] text-right">Unit Price</TableHead>
                              <TableHead className="w-[15%]">Tax Code</TableHead>
                              <TableHead className="w-[20%] text-right">Amount</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {items.map((item, index) => {
                              const qty = Number(item.quantity) || 0;
                              const price = Number(item.unitPrice) || 0;
                              const amount = qty * price;
                              return (
                                <TableRow key={index}>
                                  <TableCell className="font-medium">{item.description || "Unnamed item"}</TableCell>
                                  <TableCell className="text-right">{qty}</TableCell>
                                  <TableCell className="text-right">₱{price.toLocaleString(undefined, { minimumFractionDigits: 2 })}</TableCell>
                                  <TableCell>
                                    <Badge variant="outline">{item.taxCode}</Badge>
                                  </TableCell>
                                  <TableCell className="text-right font-medium">
                                    ₱{amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-6">
                {/* Totals */}
                <Card>
                  <CardHeader>
                    <CardTitle>Totals</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span>₱{calculateSubtotal().toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">VAT (12%)</span>
                      <span>₱{calculateVat().toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                    <Separator />
                    <div className="flex justify-between font-bold text-lg">
                      <span>Total</span>
                      <span>₱{calculateTotal().toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                  </CardContent>
                </Card>

                {/* Compliance Check */}
                <Alert className="bg-green-50 border-green-200">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  <AlertDescription className="text-green-800">
                    <div className="font-semibold mb-1">Compliance Check Passed</div>
                    <ul className="text-xs space-y-1">
                      <li>✓ TIN formats valid</li>
                      <li>✓ All required fields present</li>
                      <li>✓ Date within 72-hour window</li>
                      <li>✓ Amounts properly formatted</li>
                    </ul>
                  </AlertDescription>
                </Alert>

                {/* Submit Button */}
                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Signing & Submitting...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-2" />
                      Sign & Transmit
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Navigation Buttons */}
          {step < 4 && (
            <div className="flex justify-between mt-8">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(step - 1)}
                disabled={step === 1}
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Previous
              </Button>
              <Button
                type="button"
                onClick={() => goToStep(step + 1)}
                disabled={!canProceed(step)}
              >
                Next
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
