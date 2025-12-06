"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, CheckCheck, AlertTriangle, Clock, XCircle, Key, FileText } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { customInstance } from "@/lib/axios";
import { cn } from "@/lib/utils";

// Types
interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  invoiceId?: string;
  signingKeyId?: string;
  isRead: string;
  readAt?: string;
  actionUrl?: string;
  actionLabel?: string;
  createdAt: string;
}

interface NotificationsResponse {
  notifications: Notification[];
  total: number;
}

interface UnreadCountResponse {
  count: number;
}

// API functions
async function getNotifications(limit = 20): Promise<NotificationsResponse> {
  return customInstance<NotificationsResponse>({
    url: `/notifications?limit=${limit}`,
    method: "GET",
  });
}

async function getUnreadCount(): Promise<UnreadCountResponse> {
  return customInstance<UnreadCountResponse>({
    url: "/notifications/unread-count",
    method: "GET",
  });
}

async function markAsRead(notificationId: string): Promise<void> {
  return customInstance<void>({
    url: `/notifications/${notificationId}/read`,
    method: "POST",
  });
}

async function markAllAsRead(): Promise<void> {
  return customInstance<void>({
    url: "/notifications/read-all",
    method: "POST",
  });
}

// Icon mapping by notification type
function getNotificationIcon(type: string) {
  switch (type) {
    case "deadline_warning":
      return <Clock className="h-4 w-4 text-yellow-500" />;
    case "transmission_failed":
      return <XCircle className="h-4 w-4 text-red-500" />;
    case "key_expiry":
      return <Key className="h-4 w-4 text-orange-500" />;
    case "duplicate_error":
      return <AlertTriangle className="h-4 w-4 text-amber-500" />;
    case "transmission_success":
      return <Check className="h-4 w-4 text-green-500" />;
    default:
      return <FileText className="h-4 w-4 text-blue-500" />;
  }
}

// Type badge color mapping
function getTypeBadgeColor(type: string): string {
  switch (type) {
    case "deadline_warning":
      return "bg-yellow-100 text-yellow-700 border-yellow-200";
    case "transmission_failed":
      return "bg-red-100 text-red-700 border-red-200";
    case "key_expiry":
      return "bg-orange-100 text-orange-700 border-orange-200";
    case "duplicate_error":
      return "bg-amber-100 text-amber-700 border-amber-200";
    case "transmission_success":
      return "bg-green-100 text-green-700 border-green-200";
    default:
      return "bg-blue-100 text-blue-700 border-blue-200";
  }
}

// Format type for display
function formatType(type: string): string {
  return type
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function NotificationCenter() {
  const [isOpen, setIsOpen] = React.useState(false);
  const queryClient = useQueryClient();

  // Fetch notifications
  const { data: notificationsData, isLoading: isLoadingNotifications } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => getNotifications(20),
    refetchInterval: 30000, // Poll every 30 seconds
    enabled: true,
  });

  // Fetch unread count
  const { data: unreadData } = useQuery({
    queryKey: ["notifications-unread-count"],
    queryFn: getUnreadCount,
    refetchInterval: 30000, // Poll every 30 seconds
  });

  // Mark as read mutation
  const markAsReadMutation = useMutation({
    mutationFn: markAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["notifications-unread-count"] });
    },
  });

  // Mark all as read mutation
  const markAllAsReadMutation = useMutation({
    mutationFn: markAllAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["notifications-unread-count"] });
    },
  });

  const notifications = notificationsData?.notifications || [];
  const unreadCount = unreadData?.count || 0;

  const handleNotificationClick = (notification: Notification) => {
    // Mark as read if not already
    if (notification.isRead !== "true") {
      markAsReadMutation.mutate(notification.id);
    }

    // Navigate to action URL if available
    if (notification.actionUrl) {
      window.location.href = notification.actionUrl;
    } else if (notification.invoiceId) {
      window.location.href = `/dashboard/invoices/${notification.invoiceId}`;
    } else if (notification.signingKeyId) {
      window.location.href = `/dashboard/settings/keys`;
    }
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9"
          aria-label="View notifications"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0" align="end">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold">Notifications</h3>
            {unreadCount > 0 && (
              <Badge variant="secondary" className="text-xs">
                {unreadCount} new
              </Badge>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => markAllAsReadMutation.mutate()}
              disabled={markAllAsReadMutation.isPending}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              <CheckCheck className="mr-1 h-3 w-3" />
              Mark all read
            </Button>
          )}
        </div>

        {/* Notification List */}
        <ScrollArea className="h-[400px]">
          {isLoadingNotifications ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Bell className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <p className="text-sm font-medium text-muted-foreground">
                No notifications
              </p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                You're all caught up!
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {notifications.map((notification) => (
                <button
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className={cn(
                    "w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors",
                    notification.isRead !== "true" && "bg-blue-50/50"
                  )}
                >
                  <div className="flex gap-3">
                    {/* Icon */}
                    <div className="flex-shrink-0 mt-0.5">
                      {getNotificationIcon(notification.type)}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={cn(
                            "text-sm font-medium truncate",
                            notification.isRead !== "true"
                              ? "text-slate-900"
                              : "text-slate-600"
                          )}
                        >
                          {notification.title}
                        </p>
                        {notification.isRead !== "true" && (
                          <span className="flex-shrink-0 h-2 w-2 rounded-full bg-blue-500 mt-1.5" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                        {notification.message}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] px-1.5 py-0",
                            getTypeBadgeColor(notification.type)
                          )}
                        >
                          {formatType(notification.type)}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">
                          {formatDistanceToNow(new Date(notification.createdAt), {
                            addSuffix: true,
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </ScrollArea>

        {/* Footer */}
        {notifications.length > 0 && (
          <div className="border-t px-4 py-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-xs text-muted-foreground hover:text-foreground"
              onClick={() => {
                setIsOpen(false);
                window.location.href = "/dashboard/notifications";
              }}
            >
              View all notifications
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

