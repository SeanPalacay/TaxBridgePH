"use client";

import Link from "next/link";
import {
  Bell,
  Globe,
  Building2,
  Key,
  Shield,
  Users,
  Settings2,
  ChevronRight,
  Server,
  FileText,
} from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Settings navigation items
const settingsCategories = [
  {
    title: "Personal Settings",
    items: [
      {
        title: "Notification Preferences",
        description: "Manage how and when you receive alerts",
        href: "/dashboard/settings/notifications",
        icon: Bell,
        iconColor: "text-blue-500",
        bgColor: "bg-blue-100",
      },
      {
        title: "Language & Localization",
        description: "Change interface language and region settings",
        href: "#language",
        icon: Globe,
        iconColor: "text-purple-500",
        bgColor: "bg-purple-100",
        badge: "In Header",
      },
    ],
  },
  {
    title: "Organization Settings",
    description: "Admin only",
    items: [
      {
        title: "Organization Profile",
        description: "View and update your business details",
        href: "/dashboard/settings/organization",
        icon: Building2,
        iconColor: "text-emerald-500",
        bgColor: "bg-emerald-100",
      },
      {
        title: "Team Members",
        description: "Manage users, roles, and permissions",
        href: "/dashboard/settings/users",
        icon: Users,
        iconColor: "text-orange-500",
        bgColor: "bg-orange-100",
      },
      {
        title: "Signing Keys",
        description: "Manage BIR-registered signing certificates",
        href: "/dashboard/settings/keys",
        icon: Shield,
        iconColor: "text-red-500",
        bgColor: "bg-red-100",
      },
      {
        title: "API Keys",
        description: "Generate and manage ERP integration tokens",
        href: "/dashboard/settings/api-keys",
        icon: Key,
        iconColor: "text-amber-500",
        bgColor: "bg-amber-100",
      },
    ],
  },
  {
    title: "System Configuration",
    description: "Admin only",
    items: [
      {
        title: "BIR API Settings",
        description: "Configure sandbox mode and API endpoints",
        href: "/dashboard/settings/bir-config",
        icon: Server,
        iconColor: "text-cyan-500",
        bgColor: "bg-cyan-100",
      },
      {
        title: "Default Values",
        description: "Set default branch codes and tax codes",
        href: "/dashboard/settings/defaults",
        icon: Settings2,
        iconColor: "text-slate-500",
        bgColor: "bg-slate-100",
      },
      {
        title: "Audit Logs",
        description: "View system activity and compliance logs",
        href: "/dashboard/audit",
        icon: FileText,
        iconColor: "text-indigo-500",
        bgColor: "bg-indigo-100",
      },
    ],
  },
];

export default function SettingsPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className="container mx-auto p-8 space-y-8 max-w-4xl">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground">
            Manage your account and system preferences
          </p>
        </div>

        {/* Settings Categories */}
        {settingsCategories.map((category) => (
          <div key={category.title} className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{category.title}</h2>
              {category.description && (
                <p className="text-sm text-muted-foreground">{category.description}</p>
              )}
            </div>
            <div className="grid gap-3">
              {category.items.map((item) => {
                const Icon = item.icon;
                const CardWrapper = item.href.startsWith("#") ? "div" : Link;
                const cardProps = item.href.startsWith("#")
                  ? {}
                  : { href: item.href };

                return (
                  <CardWrapper
                    key={item.title}
                    {...cardProps}
                    className={cn(
                      "block",
                      !item.href.startsWith("#") && "hover:shadow-md transition-shadow"
                    )}
                  >
                    <Card
                      className={cn(
                        item.href.startsWith("#") && "opacity-60 cursor-not-allowed"
                      )}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-center gap-4">
                          <div
                            className={cn(
                              "p-3 rounded-lg",
                              item.bgColor
                            )}
                          >
                            <Icon className={cn("h-5 w-5", item.iconColor)} />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h3 className="font-medium">{item.title}</h3>
                              {item.badge && (
                                <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {item.description}
                            </p>
                          </div>
                          {!item.href.startsWith("#") && (
                            <ChevronRight className="h-5 w-5 text-muted-foreground" />
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </CardWrapper>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
