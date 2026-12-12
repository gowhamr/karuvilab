"use client";

import React from "react";
import { m } from "framer-motion";
import { cn } from "@/src/lib/utils";

interface Option<T> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  className?: string;
}

interface SegmentedControlProps<T> {
  options: Option<T>[];
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

/**
 * A unified, accessible segmented control (tabs) for tool modes and settings.
 */
export const SegmentedControl = React.memo(function SegmentedControl<T extends string | number>(props: SegmentedControlProps<T>) {
  const { 
    options, 
    activeId, 
    onChange, 
    className, 
    disabled, 
    "aria-label": ariaLabel, 
    "aria-labelledby": ariaLabelledby 
  } = props;

  const id = React.useId();
  const groupRef = React.useRef<HTMLDivElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (disabled || options.length === 0) return;
    let nextIndex = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % options.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = options.length - 1;
    }
    if (nextIndex !== -1 && options[nextIndex]) {
      e.preventDefault();
      onChange(options[nextIndex]!.id);
      const buttons = groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
      buttons?.[nextIndex]?.focus();
    }
  };

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      className={cn(
        "flex p-1 bg-bg border border-border rounded-card w-fit max-w-full min-w-0 overflow-x-auto no-scrollbar",
        disabled && "opacity-50 pointer-events-none",
        className
      )}
    >
      {options.map((option, index) => {
        const isActive = activeId === option.id;
        return (
          <button
            key={String(option.id)}
            type="button"
            role="radio"
            id={`tab-${option.id}`}
            aria-checked={isActive}
            tabIndex={isActive ? 0 : -1}
            disabled={disabled}
            title={option.label}
            onClick={() => !disabled && onChange(option.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={cn(
              "relative min-h-11 flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 rounded-btn text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0 select-none cursor-pointer",
              isActive ? "text-white" : "text-text-2 hov:text-text hov:bg-surface-elevated",
              disabled && "cursor-not-allowed",
              option.className
            )}
          >
            {isActive && (
              <m.div
                layoutId={`segmented-active-${id}`}
                className="absolute inset-0 bg-primary rounded-btn z-base"
                transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
              />
            )}
            {option.icon && (
              <span className="relative z-content shrink-0" aria-hidden="true">
                {option.icon}
              </span>
            )}
            <span className="relative z-content whitespace-nowrap">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}) as <T extends string | number>(props: SegmentedControlProps<T>) => React.ReactElement;
