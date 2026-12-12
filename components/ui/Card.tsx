"use client";

import React, { forwardRef } from "react";
import { cn } from "@/src/lib/utils";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "elevated" | "glass" | "interactive";
  padding?: "none" | "sm" | "md" | "lg";
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  (
    {
      children,
      className,
      variant = "default",
      padding = "md",
      ...props
    },
    ref
  ) => {
    return (
      <div
        ref={ref}
        className={cn(
          "border transition-[transform,border-color,background-color,box-shadow] duration-150 overflow-hidden",
          
          // Radius: Cards 16px (rounded-card)
          "rounded-card",

          // Variants (solid flat surfaces, no backdrop-blur)
          variant === "default" && "bg-surface border-border",
          variant === "elevated" && "bg-surface-elevated border-border shadow-sm",
          variant === "glass" && "bg-surface border-border",
          variant === "interactive" && [
            "bg-surface border-border cursor-pointer",
            "hov:border-border-strong hov:-translate-y-0.5 hov:shadow-[0_10px_24px_rgba(15,23,42,0.06)]",
            "active:scale-[0.99]",
          ],

          // Padding scale
          padding === "none" && "p-0",
          padding === "sm" && "p-4", // 16px
          padding === "md" && "p-6", // 24px
          padding === "lg" && "p-8", // 32px

          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);

Card.displayName = "Card";
