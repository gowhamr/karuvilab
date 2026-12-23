"use client";

import React, { useMemo, useState, useEffect, useRef } from "react";
import { ToolInput } from "@/components/ui/ToolInput";
import { Checkbox } from "@/components/ui/Checkbox";
import { useEmiStore } from "@/src/features/emi-calculator/store";
import { checkAffordability } from "@/src/lib/emi-calculations";
import { cn } from "@/src/lib/utils";
import { ShieldCheck, AlertTriangle, AlertCircle } from "lucide-react";

export function AffordabilityPanel({ currentEmi }: { currentEmi: number }) {
  const affordability = useEmiStore(state => state.affordability);
  const setAffordability = useEmiStore(state => state.setAffordability);
  const showAffordability = useEmiStore(state => state.showAffordability);
  const toggleSection = useEmiStore(state => state.toggleSection);

  const [localIncome, setLocalIncome] = useState(() => String(affordability.monthlyIncome));
  const [localExisting, setLocalExisting] = useState(() => String(affordability.existingEmis));
  const [localExpenses, setLocalExpenses] = useState(() => String(affordability.monthlyExpenses));
  const [errors, setErrors] = useState<{
    monthlyIncome?: string | undefined;
    existingEmis?: string | undefined;
    monthlyExpenses?: string | undefined;
  }>({});
  const focusedRef = useRef<'income' | 'existing' | 'expenses' | null>(null);
  const timersRef = useRef<Partial<Record<'monthlyIncome' | 'existingEmis' | 'monthlyExpenses', ReturnType<typeof setTimeout>>>>({});

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach((t) => {
        if (t) clearTimeout(t);
      });
    };
  }, []);

  useEffect(() => {
    if (focusedRef.current !== 'income') setLocalIncome(String(affordability.monthlyIncome));
  }, [affordability.monthlyIncome]);

  useEffect(() => {
    if (focusedRef.current !== 'existing') setLocalExisting(String(affordability.existingEmis));
  }, [affordability.existingEmis]);

  useEffect(() => {
    if (focusedRef.current !== 'expenses') setLocalExpenses(String(affordability.monthlyExpenses));
  }, [affordability.monthlyExpenses]);

  const scheduleUpdate = (key: 'monthlyIncome' | 'existingEmis' | 'monthlyExpenses', val: string, setter: (v: string) => void) => {
    setter(val);
    if (val === "") {
      setErrors(prev => ({ ...prev, [key]: undefined }));
      return;
    }
    const num = parseFloat(val);
    if (isNaN(num) || num < 0 || num > 1000000000) {
      setErrors(prev => ({ ...prev, [key]: "Enter a valid non-negative amount." }));
      return;
    }
    setErrors(prev => ({ ...prev, [key]: undefined }));
    if (timersRef.current[key]) clearTimeout(timersRef.current[key]);
    timersRef.current[key] = setTimeout(() => {
      delete timersRef.current[key];
      setAffordability({ [key]: num });
    }, 300);
  };

  const commitField = (key: 'monthlyIncome' | 'existingEmis' | 'monthlyExpenses', val: string, setter: (v: string) => void) => {
    if (timersRef.current[key]) {
      clearTimeout(timersRef.current[key]);
      delete timersRef.current[key];
    }
    const num = parseFloat(val);
    if (!isNaN(num) && num >= 0 && num <= 1000000000) {
      setAffordability({ [key]: num });
      setErrors(prev => ({ ...prev, [key]: undefined }));
    } else {
      setter(String(affordability[key]));
      setErrors(prev => ({ ...prev, [key]: undefined }));
    }
  };

  const result = useMemo(() => 
    checkAffordability(currentEmi, affordability), 
  [currentEmi, affordability]);

  const riskColors = {
    low: "bg-success",
    medium: "bg-warning",
    high: "bg-error"
  };

  const riskIcons = {
    low: ShieldCheck,
    medium: AlertTriangle,
    high: AlertCircle
  };

  const RiskIcon = riskIcons[result.riskLevel];
  const progressScale = Math.max(0, Math.min(result.emiPercentOfDisposable, 100)) / 100;

  return (
    <div className="bg-surface border border-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <Checkbox
          id="enable-affordability"
          label="Loan Affordability & Income Ratio Check"
          checked={showAffordability}
          onChange={() => toggleSection('affordability')}
        />
      </div>

      {showAffordability && (
        <div className="space-y-6 pt-6 border-t border-border/60 mt-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
            <ToolInput
              label="Monthly Take-Home"
              type="number"
              inputMode="numeric"
              className="tabular-nums"
              value={localIncome}
              error={errors.monthlyIncome}
              onChange={(val) => scheduleUpdate('monthlyIncome', val, setLocalIncome)}
              onFocus={() => { focusedRef.current = 'income'; }}
              onBlur={() => { focusedRef.current = null; commitField('monthlyIncome', localIncome, setLocalIncome); }}
              description="Net salary / income"
            />
            <ToolInput
              label="Existing Other EMIs"
              type="number"
              inputMode="numeric"
              className="tabular-nums"
              value={localExisting}
              error={errors.existingEmis}
              onChange={(val) => scheduleUpdate('existingEmis', val, setLocalExisting)}
              onFocus={() => { focusedRef.current = 'existing'; }}
              onBlur={() => { focusedRef.current = null; commitField('existingEmis', localExisting, setLocalExisting); }}
              description="Current active loan EMIs"
            />
            <ToolInput
              label="Monthly Living Expenses"
              type="number"
              inputMode="numeric"
              className="tabular-nums"
              value={localExpenses}
              error={errors.monthlyExpenses}
              onChange={(val) => scheduleUpdate('monthlyExpenses', val, setLocalExpenses)}
              onFocus={() => { focusedRef.current = 'expenses'; }}
              onBlur={() => { focusedRef.current = null; commitField('monthlyExpenses', localExpenses, setLocalExpenses); }}
              description="Rent, food, utilities, etc."
            />
          </div>

          <div
            className="space-y-3 bg-elevated/50 border border-border/80 rounded-2xl p-4"
            aria-live="polite"
            aria-atomic="true"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-text-muted">EMI-to-Disposable Income</span>
              <div className={cn("flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border tabular-nums", 
                result.riskLevel === 'low' ? "bg-success/10 text-success border-success/20" :
                result.riskLevel === 'medium' ? "bg-warning/10 text-warning border-warning/20" :
                "bg-error/10 text-error border-error/20"
              )}>
                <RiskIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{result.riskLevel} Risk ({result.emiPercentOfDisposable.toFixed(1)}%)</span>
              </div>
            </div>
            
            {/* Hardware-accelerated Progress Bar */}
            <div
              role="progressbar"
              aria-label="EMI share of disposable income"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(Math.min(100, Math.max(0, result.emiPercentOfDisposable)))}
              className="relative h-3 w-full bg-surface border border-border rounded-full overflow-hidden"
            >
              <div 
                className={cn("h-full w-full origin-left transition-transform duration-300 ease-out motion-reduce:transition-none rounded-full", riskColors[result.riskLevel])}
                style={{ transform: `scaleX(${progressScale})` }}
              />
            </div>
            
            <div className="flex items-center justify-between gap-1 text-xs font-bold text-text-muted uppercase tracking-tight sm:tracking-wider tabular-nums">
              <span>0%</span>
              <span>25%</span>
              <span>50% Max</span>
              <span>75%</span>
              <span>100%</span>
            </div>

            <p className={cn("text-xs font-semibold leading-relaxed p-3.5 rounded-xl border mt-2", 
              result.riskLevel === 'low' ? "bg-success/10 border-success/20 text-success" :
              result.riskLevel === 'medium' ? "bg-warning/10 border-warning/20 text-warning" :
              "bg-error/10 border-error/20 text-error"
            )}>
              {result.message}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
