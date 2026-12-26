"use client";

import React, { forwardRef } from "react";
import { cn } from "@/src/lib/utils";
import { Loader2 } from "lucide-react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      type = "button",
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          "inline-flex items-center justify-center font-medium tracking-tight transition-[transform,background-color,border-color,color] duration-150 outline-none select-none cursor-pointer",
          "focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
          "active:scale-[0.985] disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100",
          
          // Radius: Button (rounded-btn)
          "rounded-btn",

          // Touch target minimum: >= 44px across all sizes
          size === "sm" && "min-h-11 h-11 px-4 text-sm gap-1.5",
          size === "md" && "min-h-12 h-12 px-5 text-base gap-2",
          size === "lg" && "min-h-14 h-14 px-6 text-lg gap-2.5",

          // Variants
          variant === "primary" && [
            "bg-primary text-white",
            "hov:bg-primary-hover hov:-translate-y-px",
          ],
          variant === "secondary" && [
            "bg-surface border border-border-strong text-text",
            "hov:bg-surface-elevated hov:-translate-y-px",
          ],
          variant === "ghost" && [
            "bg-transparent text-text-2",
            "hov:bg-surface-elevated hov:text-text",
          ],
          variant === "danger" && [
            "bg-danger-bg text-white",
            "hov:opacity-90 hov:-translate-y-px",
          ],
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
