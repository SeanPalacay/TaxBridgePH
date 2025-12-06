"use client";

import * as React from "react";

interface KPICardProps {
  title: string;
  value: number;
  variant?: "default" | "warning" | "error" | "success";
  icon?: React.ReactNode;
  description?: string;
}

export function KPICard({
  title,
  value,
  variant = "default",
  icon,
  description,
}: KPICardProps) {
  const variantStyles = {
    default: "bg-blue-50 border-blue-200 text-blue-800",
    warning: "bg-yellow-50 border-yellow-200 text-yellow-800",
    error: "bg-red-50 border-red-200 text-red-800",
    success: "bg-green-50 border-green-200 text-green-800",
  };

  return (
    <div className={`p-6 rounded-lg border ${variantStyles[variant]}`}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-medium">{title}</h3>
        {icon && <div className="text-2xl">{icon}</div>}
      </div>
      <div className="text-3xl font-bold mb-1">{value.toLocaleString()}</div>
      {description && (
        <p className="text-xs opacity-75 mt-1">{description}</p>
      )}
    </div>
  );
}

