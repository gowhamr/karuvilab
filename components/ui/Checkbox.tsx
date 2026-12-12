"use client";

import React from "react";
import { cn } from "@/src/lib/utils";

interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export function Checkbox({ label, className, id, ...props }: CheckboxProps) {
  const generatedId = React.useId();
  const finalId = id || generatedId;

  return (
    <label htmlFor={finalId} className={cn("relative flex items-center gap-3 cursor-pointer group py-2.5 min-h-11", className)}>
      <input
        type="checkbox"
        id={finalId}
        className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0 z-base disabled:cursor-not-allowed"
        {...props}
      />
      <span
        aria-hidden="true"
        className="relative flex items-center justify-center w-6 h-6 flex-shrink-0 rounded-sm border border-border bg-bg peer-checked:bg-blue peer-checked:border-blue peer-focus-visible:ring-2 peer-focus-visible:ring-border-focus peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface peer-disabled:opacity-50 transition-all pointer-events-none [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100"
      >
        <svg
          className="w-4 h-4 text-white transition-opacity stroke-[4]"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
      <span
        className="text-sm font-bold text-text-2 select-none group-hover:text-text transition-colors pt-0.5 pointer-events-none peer-disabled:opacity-50"
      >
        {label}
      </span>
    </label>
  );
}
