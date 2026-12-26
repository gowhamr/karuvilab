"use client";

import React from "react";
import { cn } from "@/src/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "primary" | "secondary" | "success" | "warning" | "danger" | "neutral" | "glass";
  size?: "sm" | "md";
}

export function Badge({
  children,
  className,
  variant = "neutral",
  size = "md",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center font-medium select-none rounded-full whitespace-nowrap leading-none",
        
        // Sizes (13px minimum floor)
        size === "sm" && "px-2.5 py-1 text-[13px]",
        size === "md" && "px-3 py-1.5 text-[13px]",

        // Variants
        variant === "primary" && "bg-primary/10 text-accent-text border border-primary/25",
        variant === "secondary" && "bg-surface-elevated text-text-2 border border-border",
        variant === "success" && "bg-success/10 text-success border border-success/25",
        variant === "warning" && "bg-warning/10 text-warning-text border border-warning/30",
        variant === "danger" && "bg-danger/10 text-danger-text border border-danger/30",
        variant === "neutral" && "bg-surface-elevated text-text-2 border border-border",
        variant === "glass" && "bg-surface-elevated text-text border border-border",

        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
