"use client";

import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import {
  FileText,
  Download,
  Calendar,
  Loader2,
  Mail,
  Clock,
  FileSpreadsheet,
  File,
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
import { Switch } from "@/components/ui/switch";

// Report types
const reportTypes = [
  {
    id: "transmitted",
    title: "Transmitted Invoices",
    description: "All successfully transmitted invoices for a period",
    icon: FileText,
    formats: ["pdf", "csv", "xlsx"],
  },
  {
    id: "errors",
    title: "Error Summary",
    description: "List of failed transmissions with error details",
    icon: FileSpreadsheet,
    formats: ["pdf", "csv", "xlsx"],
  },
  {
    id: "audit",
    title: "Audit Trail",
    description: "Complete audit log for compliance verification",
    icon: Clock,
    formats: ["pdf", "csv"],
  },
  {
    id: "compliance",
    title: "Compliance Report",
    description: "Summary report for BIR audit preparation",
    icon: File,
    formats: ["pdf"],
  },
];

export default function ReportsPage() {
  const [selectedReport, setSelectedReport] = React.useState<string | null>(null);
  const [dateRange, setDateRange] = React.useState({
    from: "",
    to: "",
  });
  const [format, setFormat] = React.useState("pdf");
  const [emailDelivery, setEmailDelivery] = React.useState(false);
  const [email, setEmail] = React.useState("");

  // Generate report mutation
  const generateMutation = useMutation({
    mutationFn: async () => {
      // In production, this would call the API
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return { success: true, downloadUrl: "#" };
    },
    onSuccess: () => {
      if (emailDelivery) {
        toast.success("Report will be sent to your email when ready");
      } else {
        toast.success("Report generated successfully");
      }
    },
    onError: () => {
      toast.error("Failed to generate report");
    },
  });

  const handleGenerate = () => {
    if (!selectedReport) {
      toast.error("Please select a report type");
      return;
    }
    if (!dateRange.from || !dateRange.to) {
      toast.error("Please select a date range");
      return;
    }
    if (emailDelivery && !email) {
      toast.error("Please enter an email address");
      return;
    }
    generateMutation.mutate();
  };

  const selectedReportType = reportTypes.find((r) => r.id === selectedReport);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6 max-w-4xl">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Report Generator</h1>
          <p className="text-muted-foreground">
            Generate compliance reports for BIR audits and internal review
          </p>
        </div>

        {/* Report Types */}
        <div className="grid md:grid-cols-2 gap-4">
          {reportTypes.map((report) => {
            const Icon = report.icon;
            const isSelected = selectedReport === report.id;

            return (
              <Card
                key={report.id}
                className={`cursor-pointer transition-all ${
                  isSelected ? "ring-2 ring-blue-500 bg-blue-50/50" : "hover:shadow-md"
                }`}
                onClick={() => setSelectedReport(report.id)}
              >
                <CardContent className="pt-6">
                  <div className="flex items-start gap-4">
                    <div
                      className={`p-3 rounded-lg ${
                        isSelected ? "bg-blue-100" : "bg-slate-100"
                      }`}
                    >
                      <Icon
                        className={`h-5 w-5 ${
                          isSelected ? "text-blue-600" : "text-slate-500"
                        }`}
                      />
                    </div>
                    <div>
                      <h3 className="font-medium">{report.title}</h3>
                      <p className="text-sm text-muted-foreground">
                        {report.description}
                      </p>
                      <div className="flex gap-1 mt-2">
                        {report.formats.map((f) => (
                          <span
                            key={f}
                            className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded uppercase"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Report Options */}
        {selectedReport && (
          <Card>
            <CardHeader>
              <CardTitle>Report Options</CardTitle>
              <CardDescription>
                Configure your {selectedReportType?.title} report
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Date Range */}
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    From Date
                  </Label>
                  <Input
                    type="date"
                    value={dateRange.from}
                    onChange={(e) =>
                      setDateRange((prev) => ({ ...prev, from: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    To Date
                  </Label>
                  <Input
                    type="date"
                    value={dateRange.to}
                    onChange={(e) =>
                      setDateRange((prev) => ({ ...prev, to: e.target.value }))
                    }
                  />
                </div>
              </div>

              {/* Format */}
              <div className="space-y-2">
                <Label>Export Format</Label>
                <Select value={format} onValueChange={setFormat}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {selectedReportType?.formats.map((f) => (
                      <SelectItem key={f} value={f}>
                        {f.toUpperCase()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Email Delivery */}
              <div className="space-y-4 p-4 bg-slate-50 rounded-lg">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <Label>Email Delivery</Label>
                  </div>
                  <Switch checked={emailDelivery} onCheckedChange={setEmailDelivery} />
                </div>
                {emailDelivery && (
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@company.com"
                  />
                )}
              </div>

              {/* Generate Button */}
              <Button
                onClick={handleGenerate}
                disabled={generateMutation.isPending}
                className="w-full"
              >
                {generateMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 mr-2" />
                    Generate Report
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

