"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { 
  LayoutDashboard, 
  PlusCircle, 
  Upload, 
  AlertTriangle, 
  FileText, 
  Settings, 
  ShieldCheck,
  LogOut,
  List,
  Activity,
  BarChart3,
  Calendar,
  Archive,
  CheckCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { NotificationCenter } from "@/components/notification-center";
import { LanguageSelector } from "@/components/language-selector";
import { GlobalSearch } from "@/components/global-search";
import { createClient, signOut } from "@/lib/supabase";
import { toast } from "sonner";

const sidebarItems = [
  {
    title: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    title: "Invoices",
    href: "/dashboard/invoices",
    icon: List,
  },
  {
    title: "New Invoice",
    href: "/dashboard/invoices/new",
    icon: PlusCircle,
  },
  {
    title: "Bulk Upload",
    href: "/dashboard/bulk-upload",
    icon: Upload,
  },
  {
    title: "Queue Monitor",
    href: "/dashboard/queue",
    icon: Activity,
  },
  {
    title: "Remediation",
    href: "/dashboard/remediation",
    icon: AlertTriangle,
  },
  {
    title: "Analytics",
    href: "/dashboard/analytics",
    icon: BarChart3,
  },
  {
    title: "Calendar",
    href: "/dashboard/calendar",
    icon: Calendar,
  },
  {
    title: "Reports",
    href: "/dashboard/reports",
    icon: FileText,
  },
  {
    title: "Archive",
    href: "/dashboard/archive",
    icon: Archive,
  },
  {
    title: "Approvals",
    href: "/dashboard/approvals",
    icon: CheckCircle,
  },
  {
    title: "Audit Logs",
    href: "/dashboard/audit",
    icon: FileText,
  },
  {
    title: "Settings",
    href: "/dashboard/settings",
    icon: Settings,
  },
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await signOut();
      toast.success("Logged out successfully");
      router.push("/login");
      router.refresh();
    } catch (error: any) {
      toast.error(error?.message || "Failed to log out");
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r fixed h-full z-10 hidden md:flex flex-col">
        <div className="h-16 flex items-center justify-between px-6 border-b">
          <Link href="/dashboard" className="flex items-center gap-2 font-bold text-blue-600 text-xl">
            <ShieldCheck className="h-6 w-6" />
            <span>TaxBridge PH</span>
          </Link>
          <div className="flex items-center gap-2">
            <GlobalSearch />
            <LanguageSelector />
            <NotificationCenter />
          </div>
        </div>
        
        <div className="flex-1 py-6 px-3 space-y-1 overflow-y-auto">
          {sidebarItems.map((item) => (
            <Link key={item.href} href={item.href}>
              <Button
                variant={pathname === item.href ? "secondary" : "ghost"}
                className={cn(
                  "w-full justify-start gap-3 mb-1",
                  pathname === item.href && "bg-blue-50 text-blue-700 hover:bg-blue-100"
                )}
              >
                <item.icon size={18} />
                {item.title}
              </Button>
            </Link>
          ))}
        </div>

        <div className="p-4 border-t">
          <div className="bg-slate-50 p-4 rounded-lg mb-4 border">
            <p className="text-xs font-semibold text-slate-500 mb-1">CURRENT TENANT</p>
            <p className="font-medium text-sm truncate">Acme Corp Inc.</p>
            <p className="text-xs text-slate-400 truncate">TIN: 123-456-789-00000</p>
          </div>
          <Button 
            variant="outline" 
            className="w-full gap-2 text-slate-600"
            onClick={handleLogout}
          >
            <LogOut size={16} />
            Log Out
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:ml-64 min-h-screen flex flex-col">
        {/* Mobile Header (visible only on small screens) */}
        <header className="md:hidden h-16 bg-white border-b flex items-center px-4 justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2 font-bold text-blue-600">
            <ShieldCheck className="h-6 w-6" />
            <span>TaxBridge PH</span>
          </div>
          <div className="flex items-center gap-1">
            <LanguageSelector />
            <NotificationCenter />
          </div>
        </header>

        <div className="flex-1">
          {children}
        </div>
      </main>
    </div>
  );
}
