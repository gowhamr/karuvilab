'use client';

import { useState, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface ToolInfoSectionProps {
  toolId?: string; // Kept for backwards compatibility if needed
  id: string;
  title: string;
  preview?: string;
  isOpen?: boolean;
  onToggle?: (isOpen: boolean) => void;
  children: React.ReactNode;
}

export function ToolInfoSection({ id, title, preview, isOpen: controlledIsOpen, onToggle, children }: ToolInfoSectionProps) {
  const [internalIsOpen, setInternalIsOpen] = useState(controlledIsOpen || false);
  
  const isControlled = controlledIsOpen !== undefined && onToggle !== undefined;
  const isOpen = isControlled ? controlledIsOpen : internalIsOpen;

  useEffect(() => {
    if (controlledIsOpen !== undefined) {
      setInternalIsOpen(controlledIsOpen);
    }
  }, [controlledIsOpen]);



  return (
    <details 
      id={id}
      open={isOpen}
      onToggle={(e) => {
        const newState = (e.target as HTMLDetailsElement).open;
        if (isControlled) {
          if (newState !== controlledIsOpen) {
            onToggle?.(newState);
          }
        } else {
          setInternalIsOpen(newState);
        }
      }}
      className="group bg-surface border border-border shadow-sm rounded-2xl md:rounded-3xl overflow-hidden transition-colors duration-200 scroll-mt-20 scroll-mb-24"
    >
      <summary 
        className="flex flex-col p-5 md:p-6 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus select-none list-none [&::-webkit-details-marker]:hidden"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl md:text-2xl font-medium tracking-tight text-text group-hov:text-accent-text transition-colors">
            {title}
          </h2>
          <div className="w-8 h-8 rounded-full bg-surface-elevated flex items-center justify-center shrink-0 group-hov:bg-primary/10 transition-colors">
            <ChevronDown className={cn("w-4 h-4 text-text-muted transition-transform duration-300", isOpen && "rotate-180")} aria-hidden="true" />
          </div>
        </div>
        {!isOpen && preview && (
          <div className="mt-2 text-sm text-text-muted flex items-center justify-between gap-3 animate-in fade-in">
            <span className="truncate flex-1">{preview}</span>
            <span className="text-accent-text hov:text-accent-text font-medium text-[13px] shrink-0 inline-flex items-center gap-1">
              Open guide and FAQ <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </div>
        )}
      </summary>
      
      {isOpen && (
        <div className="px-5 pt-5 pb-6 md:px-6 md:pt-6 md:pb-8 border-t border-border animate-in fade-in slide-in-from-top-2 duration-300">
          {children}
        </div>
      )}
    </details>
  );
}
