import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface KPICardProps {
  title: string;
  value: number;
  description: string;
  icon: LucideIcon;
  variant?: "default" | "warning" | "danger";
  className?: string;
}

export function KPICard({
  title,
  value,
  description,
  icon: Icon,
  variant = "default",
  className,
}: KPICardProps) {
  const variantStyles = {
    default: "border-gray-200",
    warning: "border-yellow-500 bg-yellow-50",
    danger: "border-red-500 bg-red-50",
  };

  const iconStyles = {
    default: "text-gray-600",
    warning: "text-yellow-600",
    danger: "text-red-600",
  };

  return (
    <Card className={cn("relative overflow-hidden", variantStyles[variant], className)}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-gray-600">
            {title}
          </CardTitle>
          <Icon className={cn("h-5 w-5", iconStyles[variant])} />
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold">{value}</div>
        <CardDescription className="mt-1">{description}</CardDescription>
      </CardContent>
    </Card>
  );
}


