"use client";

import { memo, useState, useId } from "react";
import { HelpCircle } from "lucide-react";
import { m, AnimatePresence } from "framer-motion";

interface SettingRowProps {
  label: string;
  description?: string;
  children: React.ReactNode;
  icon?: React.ElementType;
  helpText?: string;
}

export const SettingRow = memo(function SettingRow({ label, description, children, icon: Icon, helpText }: SettingRowProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6 py-6 border-b border-border last:border-0 group/row">
      <div className="flex gap-4 min-w-0">
        {Icon && (
          <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text shrink-0">
            <Icon className="w-5 h-5" aria-hidden="true" />
          </div>
        )}
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-medium text-text">{label}</h2>
            {helpText && <SettingHelp label={label} text={helpText} />}
          </div>
          {description && <p className="text-sm text-text-2 leading-relaxed max-w-lg">{description}</p>}
        </div>
      </div>
      <div className="shrink-0 pl-15 sm:pl-0">
        {children}
      </div>
    </div>
  );
});

export const SettingHelp = memo(function SettingHelp({ text, label }: { text: string; label?: string }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={label ? `Help for ${label}` : "More information"}
        aria-expanded={isOpen}
        onMouseEnter={() => setIsOpen(true)}
        onMouseLeave={() => setIsOpen(false)}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onClick={() => setIsOpen(prev => !prev)}
        onKeyDown={(e) => { if (e.key === "Escape") setIsOpen(false); }}
        className="min-w-11 min-h-11 -my-3 -mx-2 flex items-center justify-center text-text-muted hov:text-accent-text transition-colors rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
      >
        <HelpCircle className="w-4 h-4" aria-hidden="true" />
      </button>
      <AnimatePresence>
        {isOpen && (
          <m.div
            role="tooltip"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15 }}
            className="absolute z-dropdown bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3.5 bg-surface border border-border rounded-card shadow-lg text-[13px] text-text-2 leading-relaxed pointer-events-none"
          >
            {text}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
});

interface SettingSwitchProps {
  checked: boolean;
  onChange: (val: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export const SettingSwitch = memo(function SettingSwitch({ checked, onChange, disabled, ariaLabel }: SettingSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      disabled={disabled}
      className={`
        relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface
        before:content-[""] before:absolute before:-inset-3 before:block
        ${checked ? 'bg-primary' : 'bg-bg border border-border-strong'}
        ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer active:scale-[0.985]'}
      `}
    >
      <span
        aria-hidden="true"
        className={`
          inline-block h-5 w-5 transform rounded-full bg-white transition-transform duration-150 shadow-sm
          ${checked ? 'translate-x-6' : 'translate-x-1'}
        `}
      />
    </button>
  );
});

interface SettingSelectProps {
  options: { label: string; value: string }[];
  value: string;
  onChange: (val: any) => void;
  ariaLabel?: string;
}

export const SettingSelect = memo(function SettingSelect({ options, value, onChange, ariaLabel }: SettingSelectProps) {
  const layoutGroupId = useId();

  return (
    <div className="inline-flex p-1 bg-bg border border-border rounded-card relative max-w-full overflow-x-auto no-scrollbar" role="radiogroup" aria-label={ariaLabel}>
      {options.map((opt) => {
        const isActive = value === opt.value;

        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => onChange(opt.value)}
            className={`
              relative min-h-11 min-w-14 px-3.5 py-2 rounded-btn text-[13px] font-medium whitespace-nowrap transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer
              ${isActive 
                ? 'text-white' 
                : 'text-text-2 hov:text-text'}
            `}
          >
            {isActive && (
              <m.div 
                layoutId={`active-setting-${layoutGroupId}`}
                className="absolute inset-0 bg-primary rounded-btn z-base"
                transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
              />
            )}
            <span className="relative z-content">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
});
