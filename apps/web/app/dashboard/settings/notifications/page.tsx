"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Mail,
  MessageSquare,
  Smartphone,
  Save,
  Loader2,
  Clock,
  XCircle,
  Key,
  AlertTriangle,
  CheckCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { customInstance } from "@/lib/axios";

// Types
interface NotificationSettings {
  notifyDeadlineWarning: boolean;
  notifyTransmissionFailure: boolean;
  notifyKeyExpiry: boolean;
  notifyDuplicateError: boolean;
  notifyTransmissionSuccess: boolean;
  notificationChannels: string[];
  language: string;
}

// API functions
async function getNotificationSettings(): Promise<NotificationSettings> {
  return customInstance<NotificationSettings>({
    url: "/settings/notifications",
    method: "GET",
  });
}

async function updateNotificationSettings(
  settings: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  return customInstance<NotificationSettings>({
    url: "/settings/notifications",
    method: "PATCH",
    data: settings,
  });
}

// Notification types configuration
const notificationTypes = [
  {
    id: "deadline",
    key: "notifyDeadlineWarning",
    title: "Deadline Warnings",
    description: "Get notified when invoices approach the 48-hour or 72-hour transmission deadline",
    icon: Clock,
    iconColor: "text-yellow-500",
    bgColor: "bg-yellow-50",
  },
  {
    id: "failure",
    key: "notifyTransmissionFailure",
    title: "Transmission Failures",
    description: "Get notified when invoice transmission to BIR fails (e.g., SYN002, FRS001)",
    icon: XCircle,
    iconColor: "text-red-500",
    bgColor: "bg-red-50",
  },
  {
    id: "keyExpiry",
    key: "notifyKeyExpiry",
    title: "Key Expiry Alerts",
    description: "Get notified when your signing key is about to expire or needs rotation",
    icon: Key,
    iconColor: "text-orange-500",
    bgColor: "bg-orange-50",
  },
  {
    id: "duplicate",
    key: "notifyDuplicateError",
    title: "Duplicate Errors",
    description: "Get notified when BIR reports a duplicate document submission (SYN003)",
    icon: AlertTriangle,
    iconColor: "text-amber-500",
    bgColor: "bg-amber-50",
  },
  {
    id: "success",
    key: "notifyTransmissionSuccess",
    title: "Transmission Success",
    description: "Get notified when invoices are successfully transmitted and accepted by BIR",
    icon: CheckCircle,
    iconColor: "text-green-500",
    bgColor: "bg-green-50",
  },
];

// Notification channels configuration
const channels = [
  {
    id: "email",
    label: "Email",
    description: "Receive notifications via email",
    icon: Mail,
  },
  {
    id: "in_app",
    label: "In-App",
    description: "See notifications in the dashboard",
    icon: Bell,
  },
  {
    id: "sms",
    label: "SMS",
    description: "Receive text message alerts (coming soon)",
    icon: Smartphone,
    disabled: true,
  },
];

export default function NotificationPreferencesPage() {
  const queryClient = useQueryClient();
  const [localSettings, setLocalSettings] = React.useState<NotificationSettings | null>(null);
  const [isDirty, setIsDirty] = React.useState(false);

  // Fetch settings
  const { data: settings, isLoading } = useQuery({
    queryKey: ["notification-settings"],
    queryFn: getNotificationSettings,
  });

  // Initialize local state when settings load
  React.useEffect(() => {
    if (settings && !localSettings) {
      setLocalSettings(settings);
    }
  }, [settings, localSettings]);

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: updateNotificationSettings,
    onSuccess: () => {
      toast.success("Notification preferences saved");
      queryClient.invalidateQueries({ queryKey: ["notification-settings"] });
      setIsDirty(false);
    },
    onError: () => {
      toast.error("Failed to save preferences");
    },
  });

  // Handle toggle change
  const handleToggle = (key: string, value: boolean) => {
    setLocalSettings((prev) => prev ? { ...prev, [key]: value } : null);
    setIsDirty(true);
  };

  // Handle channel change
  const handleChannelChange = (channelId: string, checked: boolean) => {
    setLocalSettings((prev) => {
      if (!prev) return null;
      const currentChannels = prev.notificationChannels || [];
      const newChannels = checked
        ? [...currentChannels, channelId]
        : currentChannels.filter((c) => c !== channelId);
      return { ...prev, notificationChannels: newChannels };
    });
    setIsDirty(true);
  };

  // Handle save
  const handleSave = () => {
    if (localSettings) {
      updateMutation.mutate(localSettings);
    }
  };

  // Reset to saved
  const handleReset = () => {
    if (settings) {
      setLocalSettings(settings);
      setIsDirty(false);
    }
  };

  if (isLoading || !localSettings) {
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
              <h1 className="text-3xl font-bold tracking-tight">Notification Preferences</h1>
              <p className="text-muted-foreground">
                Manage how and when you receive alerts
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            {isDirty && (
              <Button variant="outline" onClick={handleReset}>
                Reset
              </Button>
            )}
            <Button
              onClick={handleSave}
              disabled={!isDirty || updateMutation.isPending}
            >
              {updateMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Preferences
            </Button>
          </div>
        </div>

        {/* Notification Types */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5" />
              Notification Types
            </CardTitle>
            <CardDescription>
              Choose which events trigger notifications
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {notificationTypes.map((type) => {
              const Icon = type.icon;
              const isEnabled = localSettings[type.key as keyof NotificationSettings] as boolean;

              return (
                <div
                  key={type.id}
                  className={`flex items-center justify-between p-4 rounded-lg border transition-colors ${
                    isEnabled ? type.bgColor : "bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`p-2 rounded-lg ${isEnabled ? "bg-white" : "bg-white"}`}
                    >
                      <Icon className={`h-5 w-5 ${isEnabled ? type.iconColor : "text-slate-400"}`} />
                    </div>
                    <div>
                      <Label
                        htmlFor={type.id}
                        className={`font-medium ${isEnabled ? "" : "text-slate-500"}`}
                      >
                        {type.title}
                      </Label>
                      <p className="text-sm text-muted-foreground">{type.description}</p>
                    </div>
                  </div>
                  <Switch
                    id={type.id}
                    checked={isEnabled}
                    onCheckedChange={(checked) => handleToggle(type.key, checked)}
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Notification Channels */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Delivery Channels
            </CardTitle>
            <CardDescription>
              Choose how you want to receive notifications
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {channels.map((channel) => {
              const Icon = channel.icon;
              const isChecked = localSettings.notificationChannels?.includes(channel.id);

              return (
                <div
                  key={channel.id}
                  className={`flex items-center gap-4 p-4 rounded-lg border ${
                    channel.disabled ? "opacity-50" : ""
                  }`}
                >
                  <Checkbox
                    id={channel.id}
                    checked={isChecked}
                    onCheckedChange={(checked) =>
                      handleChannelChange(channel.id, checked as boolean)
                    }
                    disabled={channel.disabled}
                  />
                  <div
                    className={`p-2 rounded-lg ${isChecked ? "bg-blue-100" : "bg-slate-100"}`}
                  >
                    <Icon
                      className={`h-5 w-5 ${isChecked ? "text-blue-600" : "text-slate-400"}`}
                    />
                  </div>
                  <div className="flex-1">
                    <Label
                      htmlFor={channel.id}
                      className="font-medium cursor-pointer"
                    >
                      {channel.label}
                      {channel.disabled && (
                        <Badge variant="secondary" className="ml-2 text-xs">
                          Coming Soon
                        </Badge>
                      )}
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      {channel.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Email Digest (Optional feature) */}
        <Card>
          <CardHeader>
            <CardTitle>Email Digest</CardTitle>
            <CardDescription>
              Combine multiple notifications into a single daily email
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <Label className="font-medium">Daily Digest</Label>
                <p className="text-sm text-muted-foreground">
                  Receive a summary of all notifications once per day at 8:00 AM
                </p>
              </div>
              <Switch
                disabled
                checked={false}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Coming soon - For now, you'll receive notifications immediately
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

