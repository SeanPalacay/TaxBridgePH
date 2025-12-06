"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { format, formatDistanceToNow } from "date-fns";
import {
  Activity,
  RefreshCw,
  Play,
  Pause,
  Trash2,
  RotateCcw,
  Clock,
  CheckCircle,
  XCircle,
  Loader2,
  AlertTriangle,
  FileText,
  Mail,
  Send,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { customInstance } from "@/lib/axios";
import { cn } from "@/lib/utils";

// Types
interface QueueStats {
  name: string;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: boolean;
}

interface JobInfo {
  id: string;
  name: string;
  data: Record<string, any>;
  progress: number;
  attemptsMade: number;
  failedReason?: string;
  processedOn?: number;
  finishedOn?: number;
  timestamp: number;
  state: string;
}

// API functions
async function getAllQueueStats(): Promise<{ queues: QueueStats[] }> {
  return customInstance<{ queues: QueueStats[] }>({
    url: "/queue",
    method: "GET",
  });
}

async function getJobs(
  queueName: string,
  status: string,
  limit = 50,
): Promise<{ jobs: JobInfo[] }> {
  return customInstance<{ jobs: JobInfo[] }>({
    url: `/queue/${queueName}/jobs?status=${status}&limit=${limit}`,
    method: "GET",
  });
}

async function retryJob(queueName: string, jobId: string): Promise<void> {
  return customInstance<void>({
    url: `/queue/${queueName}/jobs/${jobId}/retry`,
    method: "POST",
  });
}

async function removeJob(queueName: string, jobId: string): Promise<void> {
  return customInstance<void>({
    url: `/queue/${queueName}/jobs/${jobId}`,
    method: "DELETE",
  });
}

async function cleanCompleted(queueName: string): Promise<{ cleaned: number }> {
  return customInstance<{ cleaned: number }>({
    url: `/queue/${queueName}/clean/completed`,
    method: "POST",
  });
}

async function cleanFailed(queueName: string): Promise<{ cleaned: number }> {
  return customInstance<{ cleaned: number }>({
    url: `/queue/${queueName}/clean/failed`,
    method: "POST",
  });
}

async function pauseQueue(queueName: string): Promise<void> {
  return customInstance<void>({
    url: `/queue/${queueName}/pause`,
    method: "POST",
  });
}

async function resumeQueue(queueName: string): Promise<void> {
  return customInstance<void>({
    url: `/queue/${queueName}/resume`,
    method: "POST",
  });
}

// Queue icon mapping
function getQueueIcon(name: string) {
  switch (name) {
    case "csv-queue":
      return <FileText className="h-5 w-5" />;
    case "bir-transmission":
      return <Send className="h-5 w-5" />;
    case "email-notifications":
      return <Mail className="h-5 w-5" />;
    default:
      return <Activity className="h-5 w-5" />;
  }
}

// Queue display name
function getQueueDisplayName(name: string): string {
  switch (name) {
    case "csv-queue":
      return "CSV Processing";
    case "bir-transmission":
      return "BIR Transmission";
    case "email-notifications":
      return "Email Notifications";
    default:
      return name;
  }
}

// Queue card component
function QueueCard({
  queue,
  onPause,
  onResume,
  onCleanCompleted,
  onCleanFailed,
  isSelected,
  onSelect,
}: {
  queue: QueueStats;
  onPause: () => void;
  onResume: () => void;
  onCleanCompleted: () => void;
  onCleanFailed: () => void;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const totalJobs = queue.waiting + queue.active + queue.completed + queue.failed;
  const healthScore = totalJobs > 0 ? ((queue.completed / totalJobs) * 100).toFixed(0) : "100";

  return (
    <Card
      className={cn(
        "cursor-pointer transition-all hover:shadow-md",
        isSelected && "ring-2 ring-blue-500",
        queue.paused && "opacity-75",
      )}
      onClick={onSelect}
    >
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className={cn(
              "p-2 rounded-lg",
              queue.paused ? "bg-yellow-100" : "bg-blue-100",
            )}>
              {getQueueIcon(queue.name)}
            </div>
            <div>
              <CardTitle className="text-lg">{getQueueDisplayName(queue.name)}</CardTitle>
              <CardDescription className="text-xs">{queue.name}</CardDescription>
            </div>
          </div>
          {queue.paused ? (
            <Badge variant="outline" className="bg-yellow-100 text-yellow-700">
              Paused
            </Badge>
          ) : (
            <Badge variant="outline" className="bg-green-100 text-green-700">
              Active
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-4 gap-2 text-center mb-4">
          <div className="p-2 bg-yellow-50 rounded">
            <div className="text-lg font-bold text-yellow-700">{queue.waiting}</div>
            <div className="text-xs text-yellow-600">Waiting</div>
          </div>
          <div className="p-2 bg-blue-50 rounded">
            <div className="text-lg font-bold text-blue-700">{queue.active}</div>
            <div className="text-xs text-blue-600">Active</div>
          </div>
          <div className="p-2 bg-green-50 rounded">
            <div className="text-lg font-bold text-green-700">{queue.completed}</div>
            <div className="text-xs text-green-600">Done</div>
          </div>
          <div className="p-2 bg-red-50 rounded">
            <div className="text-lg font-bold text-red-700">{queue.failed}</div>
            <div className="text-xs text-red-600">Failed</div>
          </div>
        </div>

        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          {queue.paused ? (
            <Button size="sm" variant="outline" onClick={onResume} className="flex-1">
              <Play className="h-3 w-3 mr-1" />
              Resume
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={onPause} className="flex-1">
              <Pause className="h-3 w-3 mr-1" />
              Pause
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={onCleanCompleted}>
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// Job row component
function JobRow({
  job,
  queueName,
  onRetry,
  onRemove,
}: {
  job: JobInfo;
  queueName: string;
  onRetry: () => void;
  onRemove: () => void;
}) {
  return (
    <TableRow>
      <TableCell className="font-mono text-xs">{job.id}</TableCell>
      <TableCell>{job.name}</TableCell>
      <TableCell>
        <Badge
          variant="outline"
          className={cn(
            "text-xs",
            job.state === "completed" && "bg-green-100 text-green-700",
            job.state === "failed" && "bg-red-100 text-red-700",
            job.state === "active" && "bg-blue-100 text-blue-700",
            job.state === "waiting" && "bg-yellow-100 text-yellow-700",
            job.state === "delayed" && "bg-purple-100 text-purple-700",
          )}
        >
          {job.state}
        </Badge>
      </TableCell>
      <TableCell>
        {job.progress > 0 && (
          <div className="flex items-center gap-2">
            <div className="w-16 bg-slate-200 rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full"
                style={{ width: `${job.progress}%` }}
              />
            </div>
            <span className="text-xs">{job.progress}%</span>
          </div>
        )}
      </TableCell>
      <TableCell className="text-xs">{job.attemptsMade}</TableCell>
      <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
        {job.failedReason || "-"}
      </TableCell>
      <TableCell className="text-xs">
        {formatDistanceToNow(new Date(job.timestamp), { addSuffix: true })}
      </TableCell>
      <TableCell>
        <div className="flex gap-1">
          {job.state === "failed" && (
            <Button size="icon" variant="ghost" onClick={onRetry} title="Retry">
              <RotateCcw className="h-4 w-4" />
            </Button>
          )}
          <Button size="icon" variant="ghost" onClick={onRemove} title="Remove">
            <Trash2 className="h-4 w-4 text-red-500" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

export default function QueueMonitorPage() {
  const queryClient = useQueryClient();
  const [selectedQueue, setSelectedQueue] = React.useState<string | null>(null);
  const [jobStatus, setJobStatus] = React.useState<string>("failed");

  // Fetch all queue stats
  const { data: statsData, isLoading: isLoadingStats, refetch: refetchStats } = useQuery({
    queryKey: ["queue-stats"],
    queryFn: getAllQueueStats,
    refetchInterval: 10000, // Poll every 10 seconds
  });

  // Fetch jobs for selected queue
  const { data: jobsData, isLoading: isLoadingJobs, refetch: refetchJobs } = useQuery({
    queryKey: ["queue-jobs", selectedQueue, jobStatus],
    queryFn: () => getJobs(selectedQueue!, jobStatus),
    enabled: !!selectedQueue,
    refetchInterval: 10000,
  });

  // Mutations
  const retryMutation = useMutation({
    mutationFn: ({ queueName, jobId }: { queueName: string; jobId: string }) =>
      retryJob(queueName, jobId),
    onSuccess: () => {
      toast.success("Job queued for retry");
      refetchJobs();
      refetchStats();
    },
    onError: () => toast.error("Failed to retry job"),
  });

  const removeMutation = useMutation({
    mutationFn: ({ queueName, jobId }: { queueName: string; jobId: string }) =>
      removeJob(queueName, jobId),
    onSuccess: () => {
      toast.success("Job removed");
      refetchJobs();
      refetchStats();
    },
    onError: () => toast.error("Failed to remove job"),
  });

  const pauseMutation = useMutation({
    mutationFn: pauseQueue,
    onSuccess: () => {
      toast.success("Queue paused");
      refetchStats();
    },
    onError: () => toast.error("Failed to pause queue"),
  });

  const resumeMutation = useMutation({
    mutationFn: resumeQueue,
    onSuccess: () => {
      toast.success("Queue resumed");
      refetchStats();
    },
    onError: () => toast.error("Failed to resume queue"),
  });

  const cleanCompletedMutation = useMutation({
    mutationFn: cleanCompleted,
    onSuccess: (data) => {
      toast.success(`Cleaned ${data.cleaned} completed jobs`);
      refetchStats();
      refetchJobs();
    },
    onError: () => toast.error("Failed to clean jobs"),
  });

  const cleanFailedMutation = useMutation({
    mutationFn: cleanFailed,
    onSuccess: (data) => {
      toast.success(`Cleaned ${data.cleaned} failed jobs`);
      refetchStats();
      refetchJobs();
    },
    onError: () => toast.error("Failed to clean jobs"),
  });

  const queues = statsData?.queues || [];
  const jobs = jobsData?.jobs || [];

  // Auto-select first queue
  React.useEffect(() => {
    if (queues.length > 0 && !selectedQueue) {
      setSelectedQueue(queues[0].name);
    }
  }, [queues, selectedQueue]);

  // Calculate totals
  const totals = queues.reduce(
    (acc, q) => ({
      waiting: acc.waiting + q.waiting,
      active: acc.active + q.active,
      completed: acc.completed + q.completed,
      failed: acc.failed + q.failed,
    }),
    { waiting: 0, active: 0, completed: 0, failed: 0 },
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Queue Monitor</h1>
            <p className="text-muted-foreground">
              Monitor and manage BullMQ background job queues
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              refetchStats();
              refetchJobs();
            }}
            disabled={isLoadingStats}
          >
            <RefreshCw className={cn("h-4 w-4 mr-2", isLoadingStats && "animate-spin")} />
            Refresh
          </Button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-yellow-100 rounded-lg">
                  <Clock className="h-5 w-5 text-yellow-600" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{totals.waiting}</div>
                  <div className="text-xs text-muted-foreground">Waiting</div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <Loader2 className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{totals.active}</div>
                  <div className="text-xs text-muted-foreground">Active</div>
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
                  <div className="text-2xl font-bold">{totals.completed}</div>
                  <div className="text-xs text-muted-foreground">Completed</div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-red-100 rounded-lg">
                  <XCircle className="h-5 w-5 text-red-600" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{totals.failed}</div>
                  <div className="text-xs text-muted-foreground">Failed</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Queue Cards */}
        <div className="grid md:grid-cols-3 gap-4">
          {isLoadingStats ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="h-48" />
              </Card>
            ))
          ) : (
            queues.map((queue) => (
              <QueueCard
                key={queue.name}
                queue={queue}
                isSelected={selectedQueue === queue.name}
                onSelect={() => setSelectedQueue(queue.name)}
                onPause={() => pauseMutation.mutate(queue.name)}
                onResume={() => resumeMutation.mutate(queue.name)}
                onCleanCompleted={() => cleanCompletedMutation.mutate(queue.name)}
                onCleanFailed={() => cleanFailedMutation.mutate(queue.name)}
              />
            ))
          )}
        </div>

        {/* Job List */}
        {selectedQueue && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Jobs - {getQueueDisplayName(selectedQueue)}</CardTitle>
                  <CardDescription>View and manage jobs in this queue</CardDescription>
                </div>
                <Tabs value={jobStatus} onValueChange={setJobStatus}>
                  <TabsList>
                    <TabsTrigger value="waiting">Waiting</TabsTrigger>
                    <TabsTrigger value="active">Active</TabsTrigger>
                    <TabsTrigger value="completed">Completed</TabsTrigger>
                    <TabsTrigger value="failed">Failed</TabsTrigger>
                    <TabsTrigger value="delayed">Delayed</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[100px]">Job ID</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>State</TableHead>
                      <TableHead>Progress</TableHead>
                      <TableHead>Attempts</TableHead>
                      <TableHead>Error</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead className="w-[80px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoadingJobs ? (
                      <TableRow>
                        <TableCell colSpan={8} className="h-24 text-center">
                          <RefreshCw className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
                        </TableCell>
                      </TableRow>
                    ) : jobs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="h-24 text-center">
                          No {jobStatus} jobs found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      jobs.map((job) => (
                        <JobRow
                          key={job.id}
                          job={job}
                          queueName={selectedQueue}
                          onRetry={() =>
                            retryMutation.mutate({ queueName: selectedQueue, jobId: job.id })
                          }
                          onRemove={() =>
                            removeMutation.mutate({ queueName: selectedQueue, jobId: job.id })
                          }
                        />
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

