"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Toaster } from "sonner";
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle,
  XCircle,
  RefreshCw,
  Download,
  Calendar,
  Loader2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { customInstance } from "@/lib/axios";
import { cn } from "@/lib/utils";

// Types
interface AnalyticsData {
  summary: {
    totalTransmitted: number;
    successRate: number;
    avgLatency: number;
    errorCount: number;
    trend: number;
  };
  dailyVolume: { date: string; count: number }[];
  errorDistribution: { code: string; count: number; percentage: number }[];
  peakHours: { hour: number; count: number }[];
}

// Mock API
async function getAnalytics(period: string): Promise<AnalyticsData> {
  await new Promise((resolve) => setTimeout(resolve, 500));

  return {
    summary: {
      totalTransmitted: 12847,
      successRate: 98.7,
      avgLatency: 342,
      errorCount: 167,
      trend: 12.5,
    },
    dailyVolume: Array.from({ length: 30 }, (_, i) => ({
      date: new Date(Date.now() - (29 - i) * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      count: Math.floor(Math.random() * 500) + 100,
    })),
    errorDistribution: [
      { code: "SYN002", count: 89, percentage: 53.3 },
      { code: "FRS001", count: 45, percentage: 26.9 },
      { code: "SYN003", count: 23, percentage: 13.8 },
      { code: "OTHER", count: 10, percentage: 6.0 },
    ],
    peakHours: Array.from({ length: 24 }, (_, i) => ({
      hour: i,
      count: Math.floor(Math.random() * 100) + (i >= 8 && i <= 17 ? 100 : 20),
    })),
  };
}

// Simple bar chart component
function SimpleBarChart({ data, maxValue }: { data: { value: number; label: string }[]; maxValue: number }) {
  return (
    <div className="flex items-end gap-1 h-40">
      {data.map((item, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <div
            className="w-full bg-blue-500 rounded-t transition-all"
            style={{ height: `${(item.value / maxValue) * 100}%` }}
          />
          <span className="text-[10px] text-muted-foreground">{item.label}</span>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsPage() {
  const [period, setPeriod] = React.useState("30d");

  const { data: analytics, isLoading, refetch } = useQuery({
    queryKey: ["analytics", period],
    queryFn: () => getAnalytics(period),
  });

  const maxDailyVolume = analytics
    ? Math.max(...analytics.dailyVolume.map((d) => d.count))
    : 0;

  const maxHourlyVolume = analytics
    ? Math.max(...analytics.peakHours.map((h) => h.count))
    : 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Transmission Analytics</h1>
            <p className="text-muted-foreground">
              Monitor BIR API performance and transmission metrics
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="w-[150px]">
                <Calendar className="h-4 w-4 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7d">Last 7 days</SelectItem>
                <SelectItem value="30d">Last 30 days</SelectItem>
                <SelectItem value="90d">Last 90 days</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
            <Button variant="outline">
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : analytics ? (
          <>
            {/* Summary Cards */}
            <div className="grid md:grid-cols-4 gap-4">
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Total Transmitted</p>
                      <p className="text-3xl font-bold">{analytics.summary.totalTransmitted.toLocaleString()}</p>
                    </div>
                    <div className="p-3 bg-blue-100 rounded-lg">
                      <CheckCircle className="h-6 w-6 text-blue-600" />
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1 text-sm text-green-600">
                    <TrendingUp className="h-4 w-4" />
                    <span>{analytics.summary.trend}% from last period</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Success Rate</p>
                      <p className="text-3xl font-bold">{analytics.summary.successRate}%</p>
                    </div>
                    <div className="p-3 bg-green-100 rounded-lg">
                      <BarChart3 className="h-6 w-6 text-green-600" />
                    </div>
                  </div>
                  <div className="mt-2">
                    <Badge variant="outline" className="bg-green-100 text-green-700">
                      Excellent
                    </Badge>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Avg Latency</p>
                      <p className="text-3xl font-bold">{analytics.summary.avgLatency}ms</p>
                    </div>
                    <div className="p-3 bg-yellow-100 rounded-lg">
                      <Clock className="h-6 w-6 text-yellow-600" />
                    </div>
                  </div>
                  <div className="mt-2">
                    <Badge variant="outline" className="bg-yellow-100 text-yellow-700">
                      Good
                    </Badge>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Total Errors</p>
                      <p className="text-3xl font-bold">{analytics.summary.errorCount}</p>
                    </div>
                    <div className="p-3 bg-red-100 rounded-lg">
                      <XCircle className="h-6 w-6 text-red-600" />
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1 text-sm text-red-600">
                    <TrendingDown className="h-4 w-4" />
                    <span>1.3% error rate</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Charts */}
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Daily Volume */}
              <Card>
                <CardHeader>
                  <CardTitle>Daily Transmission Volume</CardTitle>
                  <CardDescription>Number of invoices transmitted per day</CardDescription>
                </CardHeader>
                <CardContent>
                  <SimpleBarChart
                    data={analytics.dailyVolume.slice(-14).map((d) => ({
                      value: d.count,
                      label: d.date.slice(-2),
                    }))}
                    maxValue={maxDailyVolume}
                  />
                </CardContent>
              </Card>

              {/* Peak Hours */}
              <Card>
                <CardHeader>
                  <CardTitle>Peak Transmission Hours</CardTitle>
                  <CardDescription>Distribution of transmissions by hour</CardDescription>
                </CardHeader>
                <CardContent>
                  <SimpleBarChart
                    data={analytics.peakHours.map((h) => ({
                      value: h.count,
                      label: `${h.hour}`,
                    }))}
                    maxValue={maxHourlyVolume}
                  />
                </CardContent>
              </Card>
            </div>

            {/* Error Distribution */}
            <Card>
              <CardHeader>
                <CardTitle>Error Code Distribution</CardTitle>
                <CardDescription>Breakdown of transmission errors by BIR error code</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {analytics.errorDistribution.map((error) => (
                    <div key={error.code} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="font-mono">
                            {error.code}
                          </Badge>
                          <span className="text-sm text-muted-foreground">
                            {error.count} errors
                          </span>
                        </div>
                        <span className="text-sm font-medium">{error.percentage}%</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            error.code === "SYN002" && "bg-red-500",
                            error.code === "FRS001" && "bg-yellow-500",
                            error.code === "SYN003" && "bg-orange-500",
                            error.code === "OTHER" && "bg-slate-400"
                          )}
                          style={{ width: `${error.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}

