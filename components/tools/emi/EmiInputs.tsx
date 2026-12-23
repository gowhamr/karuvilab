"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { ToolInput } from "@/components/ui/ToolInput";
import { SliderField } from "@/components/ui/SliderField";
import { Checkbox } from "@/components/ui/Checkbox";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/Accordion";
import { useEmiStore } from "@/src/features/emi-calculator/store";
import { useShallow } from "zustand/react/shallow";
import { formatCurrency } from "@/src/features/calculators/emi";
import { Home, Car, Briefcase, GraduationCap, RotateCcw } from "lucide-react";

const LOAN_CATEGORIES = [
  { 
    id: "home", 
    label: "Home Loan", 
    icon: Home, 
    amount: 5000000, 
    rate: 8.5, 
    tenureMonths: 240 
  },
  { 
    id: "car", 
    label: "Car Loan", 
    icon: Car, 
    amount: 1000000, 
    rate: 9.0, 
    tenureMonths: 60 
  },
  { 
    id: "personal", 
    label: "Personal Loan", 
    icon: Briefcase, 
    amount: 500000, 
    rate: 12.5, 
    tenureMonths: 36 
  },
  { 
    id: "education", 
    label: "Education Loan", 
    icon: GraduationCap, 
    amount: 1500000, 
    rate: 10.0, 
    tenureMonths: 84 
  },
];

const LOAN_PRESETS = [
  { label: "₹5 Lakh", value: 500000 },
  { label: "₹10 Lakh", value: 1000000 },
  { label: "₹25 Lakh", value: 2500000 },
  { label: "₹50 Lakh", value: 5000000 },
  { label: "₹75 Lakh", value: 7500000 },
  { label: "₹1 Crore", value: 10000000 },
  { label: "₹2 Crore", value: 20000000 },
];

const RATE_PRESETS = [
  { label: "6.5%", value: 6.5 },
  { label: "7.5%", value: 7.5 },
  { label: "8.5%", value: 8.5 },
  { label: "9.5%", value: 9.5 },
  { label: "10.5%", value: 10.5 },
  { label: "12.0%", value: 12.0 },
  { label: "14.0%", value: 14.0 },
];

const YEAR_PRESETS = [
  { label: "1Y", months: 12 },
  { label: "3Y", months: 36 },
  { label: "5Y", months: 60 },
  { label: "7Y", months: 84 },
  { label: "10Y", months: 120 },
  { label: "15Y", months: 180 },
  { label: "20Y", months: 240 },
  { label: "25Y", months: 300 },
  { label: "30Y", months: 360 },
];

function formatIndianNumberWords(num: number): string {
  if (!num || isNaN(num) || num <= 0) return "";
  if (num >= 10000000) {
    const cr = num / 10000000;
    return `${cr % 1 === 0 ? cr : cr.toFixed(2)} Crore`;
  }
  if (num >= 100000) {
    const lakh = num / 100000;
    return `${lakh % 1 === 0 ? lakh : lakh.toFixed(2)} Lakh`;
  }
  if (num >= 1000) {
    const k = num / 1000;
    return `${k % 1 === 0 ? k : k.toFixed(1)} Thousand`;
  }
  return "";
}

export function EmiInputs() {
  const { 
    inputs, 
    setInputs, 
    resetInputs,
    showMoratorium, 
    showFloatingRate, 
    toggleSection 
  } = useEmiStore(useShallow(state => ({
    inputs: state.inputs,
    setInputs: state.setInputs,
    resetInputs: state.resetInputs,
    showMoratorium: state.showMoratorium,
    showFloatingRate: state.showFloatingRate,
    toggleSection: state.toggleSection
  })));

  // Local string buffers to enable clearing and typing smoothly without snapping back
  const [localYears, setLocalYears] = useState<string>(() => {
    const yr = (inputs.tenureMonths ?? 240) / 12;
    return String(yr % 1 === 0 ? yr : parseFloat(yr.toFixed(2)));
  });
  const [localMonths, setLocalMonths] = useState<string>(() => String(inputs.tenureMonths ?? 240));
  const [localAmount, setLocalAmount] = useState<string>(() => String(inputs.loanAmount ?? 5000000));
  const [localRate, setLocalRate] = useState<string>(() => String(inputs.interestRate ?? 8.5));
  const [localMoratoriumMonths, setLocalMoratoriumMonths] = useState<string>(() => String(inputs.moratorium?.months ?? 3));

  const [errors, setErrors] = useState<{
    amount?: string | undefined;
    rate?: string | undefined;
    years?: string | undefined;
    months?: string | undefined;
    moratorium?: string | undefined;
  }>({});

  const focusedFieldRef = useRef<'amount' | 'rate' | 'years' | 'months' | 'moratorium' | null>(null);
  const debounceTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const clearPendingTimers = useCallback(() => {
    Object.values(debounceTimersRef.current).forEach(clearTimeout);
    debounceTimersRef.current = {};
  }, []);

  useEffect(() => clearPendingTimers, [clearPendingTimers]);

  const scheduleCommit = useCallback((key: string, fn: () => void) => {
    if (debounceTimersRef.current[key]) {
      clearTimeout(debounceTimersRef.current[key]);
    }
    debounceTimersRef.current[key] = setTimeout(() => {
      delete debounceTimersRef.current[key];
      fn();
    }, 300);
  }, []);

  // Synchronize local buffers when store changes externally (e.g. from preset chips or resets)
  useEffect(() => {
    const yr = (inputs.tenureMonths || 240) / 12;
    const yrStr = String(yr % 1 === 0 ? yr : parseFloat(yr.toFixed(2)));
    if (focusedFieldRef.current !== 'years') {
      setLocalYears(prev => (parseFloat(prev) === yr ? prev : yrStr));
    }
    if (focusedFieldRef.current !== 'months') {
      setLocalMonths(prev => (parseInt(prev, 10) === inputs.tenureMonths ? prev : String(inputs.tenureMonths)));
    }
  }, [inputs.tenureMonths]);

  useEffect(() => {
    if (focusedFieldRef.current === 'amount') return;
    setLocalAmount(prev => (parseFloat(prev) === inputs.loanAmount ? prev : String(inputs.loanAmount)));
  }, [inputs.loanAmount]);

  useEffect(() => {
    if (focusedFieldRef.current === 'rate') return;
    setLocalRate(prev => (parseFloat(prev) === inputs.interestRate ? prev : String(inputs.interestRate)));
  }, [inputs.interestRate]);

  useEffect(() => {
    if (focusedFieldRef.current === 'moratorium') return;
    const mo = inputs.moratorium?.months ?? 3;
    setLocalMoratoriumMonths(prev => (parseInt(prev, 10) === mo ? prev : String(mo)));
  }, [inputs.moratorium?.months]);

  const commitYears = useCallback((val: string) => {
    const yr = parseFloat(val);
    if (!isNaN(yr) && yr > 0 && yr <= 50) {
      const mo = Math.round(yr * 12);
      setLocalMonths(String(mo));
      setInputs({ tenureMonths: mo });
      setErrors(prev => ({ ...prev, years: undefined, months: undefined }));
    } else {
      const currentYr = (inputs.tenureMonths ?? 240) / 12;
      setLocalYears(String(currentYr % 1 === 0 ? currentYr : parseFloat(currentYr.toFixed(2))));
      setErrors(prev => ({ ...prev, years: undefined }));
    }
  }, [inputs.tenureMonths, setInputs]);

  const commitMonths = useCallback((val: string) => {
    const mo = parseInt(val, 10);
    if (!isNaN(mo) && mo >= 1 && mo <= 600) {
      const yr = mo / 12;
      setLocalYears(String(yr % 1 === 0 ? yr : parseFloat(yr.toFixed(2))));
      setInputs({ tenureMonths: mo });
      setErrors(prev => ({ ...prev, months: undefined, years: undefined }));
    } else {
      setLocalMonths(String(inputs.tenureMonths ?? 240));
      setErrors(prev => ({ ...prev, months: undefined }));
    }
  }, [inputs.tenureMonths, setInputs]);

  const commitAmount = useCallback((val: string) => {
    const amt = parseFloat(val);
    if (!isNaN(amt) && amt > 0 && amt <= 1000000000) {
      setInputs({ loanAmount: amt });
      setErrors(prev => ({ ...prev, amount: undefined }));
    } else {
      setLocalAmount(String(inputs.loanAmount ?? 5000000));
      setErrors(prev => ({ ...prev, amount: undefined }));
    }
  }, [inputs.loanAmount, setInputs]);

  const commitRate = useCallback((val: string) => {
    const r = parseFloat(val);
    if (!isNaN(r) && r >= 0 && r <= 50) {
      setInputs({ interestRate: r });
      setErrors(prev => ({ ...prev, rate: undefined }));
    } else {
      setLocalRate(String(inputs.interestRate ?? 8.5));
      setErrors(prev => ({ ...prev, rate: undefined }));
    }
  }, [inputs.interestRate, setInputs]);

  const commitMoratoriumMonths = useCallback((val: string) => {
    const mo = parseInt(val, 10);
    const type = inputs.moratorium?.type ?? "interest-only";
    if (!isNaN(mo) && mo >= 0 && mo <= 60) {
      setInputs({ moratorium: { months: mo, type } });
      setErrors(prev => ({ ...prev, moratorium: undefined }));
    } else {
      setLocalMoratoriumMonths(String(inputs.moratorium?.months ?? 3));
      setErrors(prev => ({ ...prev, moratorium: undefined }));
    }
  }, [inputs.moratorium?.months, inputs.moratorium?.type, setInputs]);

  // Handlers: update local buffer immediately, commit to store debounced (300ms) or onBlur
  const handleYearsChange = (val: string) => {
    setLocalYears(val);
    if (val === "" || val === ".") {
      setErrors(prev => ({ ...prev, years: undefined }));
      return;
    }
    const yr = parseFloat(val);
    if (isNaN(yr) || yr <= 0 || yr > 50) {
      setErrors(prev => ({ ...prev, years: "Enter between 0.1 and 50 years (up to 600 months)." }));
      return;
    }
    setErrors(prev => ({ ...prev, years: undefined, months: undefined }));
    const mo = Math.round(yr * 12);
    setLocalMonths(String(mo));
    scheduleCommit('tenure', () => setInputs({ tenureMonths: mo }));
  };

  const handleMonthsChange = (val: string) => {
    setLocalMonths(val);
    if (val === "") {
      setErrors(prev => ({ ...prev, months: undefined }));
      return;
    }
    const mo = parseInt(val, 10);
    if (isNaN(mo) || mo < 1 || mo > 600) {
      setErrors(prev => ({ ...prev, months: "Enter between 1 and 600 months." }));
      return;
    }
    setErrors(prev => ({ ...prev, months: undefined, years: undefined }));
    const yr = mo / 12;
    setLocalYears(String(yr % 1 === 0 ? yr : parseFloat(yr.toFixed(2))));
    scheduleCommit('tenure', () => setInputs({ tenureMonths: mo }));
  };

  const handleAmountChange = (val: string) => {
    setLocalAmount(val);
    if (val === "") {
      setErrors(prev => ({ ...prev, amount: undefined }));
      return;
    }
    const amt = parseFloat(val);
    if (isNaN(amt) || amt <= 0 || amt > 1000000000) {
      setErrors(prev => ({ ...prev, amount: "Enter a loan amount between ₹1 and ₹100 Cr." }));
      return;
    }
    setErrors(prev => ({ ...prev, amount: undefined }));
    scheduleCommit('amount', () => setInputs({ loanAmount: amt }));
  };

  const handleRateChange = (val: string) => {
    setLocalRate(val);
    if (val === "" || val === ".") {
      setErrors(prev => ({ ...prev, rate: undefined }));
      return;
    }
    const r = parseFloat(val);
    if (isNaN(r) || r < 0 || r > 50) {
      setErrors(prev => ({ ...prev, rate: "Enter an annual rate between 0% and 50%." }));
      return;
    }
    setErrors(prev => ({ ...prev, rate: undefined }));
    scheduleCommit('rate', () => setInputs({ interestRate: r }));
  };

  const handleMoratoriumChange = (val: string) => {
    setLocalMoratoriumMonths(val);
    if (val === "") {
      setErrors(prev => ({ ...prev, moratorium: undefined }));
      return;
    }
    const mo = parseInt(val, 10);
    if (isNaN(mo) || mo < 0 || mo > 60) {
      setErrors(prev => ({ ...prev, moratorium: "Enter between 0 and 60 moratorium months." }));
      return;
    }
    setErrors(prev => ({ ...prev, moratorium: undefined }));
    const type = inputs.moratorium?.type ?? "interest-only";
    scheduleCommit('moratorium', () => setInputs({ moratorium: { months: mo, type } }));
  };

  const tenureYears = inputs.tenureMonths / 12;
  const wordDisplay = formatIndianNumberWords(inputs.loanAmount);

  const handleResetDefaults = () => {
    clearPendingTimers();
    setErrors({});
    setLocalAmount("5000000");
    setLocalRate("8.5");
    setLocalYears("20");
    setLocalMonths("240");
    setLocalMoratoriumMonths("3");
    resetInputs();
  };

  return (
    <div className="space-y-6">
      {/* 0. Quick Loan Category Presets */}
      <div className="space-y-2 scroll-mt-20 scroll-mb-24">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">Loan Type Presets</span>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 px-3 py-2 rounded-lg text-xs font-semibold text-text-muted hover:text-text hover:bg-elevated transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            title="Reset all inputs and toggles to defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
        <div role="group" aria-label="Loan type presets" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {LOAN_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = 
              inputs.loanAmount === cat.amount && 
              inputs.interestRate === cat.rate && 
              inputs.tenureMonths === cat.tenureMonths;

            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  clearPendingTimers();
                  setErrors({});
                  setLocalAmount(String(cat.amount));
                  setLocalRate(String(cat.rate));
                  setLocalMonths(String(cat.tenureMonths));
                  setLocalYears(String(cat.tenureMonths / 12));
                  setInputs({ 
                    loanAmount: cat.amount, 
                    interestRate: cat.rate, 
                    tenureMonths: cat.tenureMonths 
                  });
                }}
                className={`min-h-11 flex items-center gap-2 p-2.5 rounded-xl border text-left transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                  isSelected
                    ? "bg-blue/10 border-blue text-blue shadow-sm"
                    : "bg-elevated/40 border-border hover:border-border/80 text-text hover:bg-elevated"
                }`}
              >
                <div className={`p-1.5 rounded-lg ${isSelected ? "bg-blue text-white" : "bg-surface text-text-muted"}`}>
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{cat.label}</p>
                  <p className="text-xs text-text-muted truncate tabular-nums">{cat.rate}% · {cat.tenureMonths / 12}Y</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. Loan Amount Section */}
      <div className="space-y-2" data-input-field="loan-amount">
        <ToolInput
          label="Loan Amount"
          type="number"
          inputMode="numeric"
          className="tabular-nums"
          value={localAmount}
          error={errors.amount}
          onChange={handleAmountChange}
          onFocus={() => { focusedFieldRef.current = 'amount'; }}
          onBlur={() => {
            focusedFieldRef.current = null;
            if (debounceTimersRef.current.amount) {
              clearTimeout(debounceTimersRef.current.amount);
              delete debounceTimersRef.current.amount;
            }
            commitAmount(localAmount);
          }}
          description={wordDisplay ? `${formatCurrency(inputs.loanAmount)} (${wordDisplay})` : "Total Principal Amount"}
        />
        {/* Quick Amount Chips */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {LOAN_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              aria-pressed={inputs.loanAmount === preset.value}
              onClick={() => {
                clearPendingTimers();
                setErrors(prev => ({ ...prev, amount: undefined }));
                setLocalAmount(String(preset.value));
                setInputs({ loanAmount: preset.value });
              }}
              className={`min-h-11 min-w-11 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer border outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                inputs.loanAmount === preset.value
                  ? "bg-blue text-white border-blue shadow-sm"
                  : "bg-elevated text-text-muted hover:text-text border-border hover:border-border/80"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Interest Rate Section */}
      <div className="space-y-2" data-input-field="interest-rate">
        <ToolInput
          label="Interest Rate (% p.a.)"
          type="number"
          inputMode="decimal"
          step="0.1"
          className="tabular-nums"
          value={localRate}
          error={errors.rate}
          onChange={handleRateChange}
          onFocus={() => { focusedFieldRef.current = 'rate'; }}
          onBlur={() => {
            focusedFieldRef.current = null;
            if (debounceTimersRef.current.rate) {
              clearTimeout(debounceTimersRef.current.rate);
              delete debounceTimersRef.current.rate;
            }
            commitRate(localRate);
          }}
          description="Annual Rate (%)"
        />
        {/* Quick Rate Chips */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {RATE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              aria-pressed={inputs.interestRate === preset.value}
              onClick={() => {
                clearPendingTimers();
                setErrors(prev => ({ ...prev, rate: undefined }));
                setLocalRate(String(preset.value));
                setInputs({ interestRate: preset.value });
              }}
              className={`min-h-11 min-w-11 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer border outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                inputs.interestRate === preset.value
                  ? "bg-blue text-white border-blue shadow-sm"
                  : "bg-elevated text-text-muted hover:text-text border-border hover:border-border/80"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Loan Tenure Section (Dual Synchronized Years & Months) */}
      <div className="space-y-3 p-4 bg-elevated/40 border border-border/80 rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-text">Loan Tenure</span>
          <span className="text-xs font-mono font-bold text-blue tabular-nums">
            {tenureYears.toFixed(tenureYears % 1 === 0 ? 0 : 1)} {tenureYears === 1 ? "Year" : "Years"} ({inputs.tenureMonths} {inputs.tenureMonths === 1 ? "Month" : "Months"})
          </span>
        </div>

        {/* Dual Side-by-Side Inputs: Years & Months with robust local text state */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <div data-input-field="tenure-years">
            <ToolInput
              label="Tenure in Years"
              type="number"
              inputMode="decimal"
              className="tabular-nums"
              value={localYears}
              error={errors.years}
              onChange={handleYearsChange}
              onFocus={() => { focusedFieldRef.current = 'years'; }}
              onBlur={() => {
                focusedFieldRef.current = null;
                if (debounceTimersRef.current.tenure) {
                  clearTimeout(debounceTimersRef.current.tenure);
                  delete debounceTimersRef.current.tenure;
                }
                commitYears(localYears);
              }}
              description="e.g. 5, 10, 20, 30"
            />
          </div>
          <div data-input-field="tenure-months">
            <ToolInput
              label="Tenure in Months"
              type="number"
              inputMode="numeric"
              className="tabular-nums"
              value={localMonths}
              error={errors.months}
              onChange={handleMonthsChange}
              onFocus={() => { focusedFieldRef.current = 'months'; }}
              onBlur={() => {
                focusedFieldRef.current = null;
                if (debounceTimersRef.current.tenure) {
                  clearTimeout(debounceTimersRef.current.tenure);
                  delete debounceTimersRef.current.tenure;
                }
                commitMonths(localMonths);
              }}
              description="1 to 600 months"
            />
          </div>
        </div>

        {/* Real-Time Interactive Slider */}
        <div className="pt-2">
          <SliderField
            id="tenure-slider"
            label="Adjust Tenure Duration"
            min={1}
            max={600}
            step={1}
            value={Math.min(600, Math.max(1, inputs.tenureMonths))}
            onChange={(val) => {
              clearPendingTimers();
              setErrors(prev => ({ ...prev, years: undefined, months: undefined }));
              const yr = val / 12;
              setLocalMonths(String(val));
              setLocalYears(String(yr % 1 === 0 ? yr : parseFloat(yr.toFixed(2))));
              setInputs({ tenureMonths: val });
            }}
            format={(v) => `${(v / 12).toFixed(v % 12 === 0 ? 0 : 1)} Yr (${v} Mo)`}
          />
        </div>

        {/* Quick Tenure Preset Chips */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {YEAR_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              aria-pressed={inputs.tenureMonths === preset.months}
              onClick={() => {
                clearPendingTimers();
                setErrors(prev => ({ ...prev, years: undefined, months: undefined }));
                const yr = preset.months / 12;
                setLocalMonths(String(preset.months));
                setLocalYears(String(yr % 1 === 0 ? yr : parseFloat(yr.toFixed(2))));
                setInputs({ tenureMonths: preset.months });
              }}
              className={`min-h-11 min-w-11 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer border outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                inputs.tenureMonths === preset.months
                  ? "bg-blue text-white border-blue shadow-sm"
                  : "bg-surface text-text-muted hover:text-text border-border hover:border-border/80"
              }`}
            >
              {preset.label} ({preset.months}M)
            </button>
          ))}
        </div>
      </div>

      {/* Advanced Settings: Floating Rate & Moratorium */}
      <Accordion type="single" collapsible className="bg-elevated/40 border border-border/80 rounded-2xl px-4 sm:px-6">
        <AccordionItem value="advanced-settings" className="border-none">
          <AccordionTrigger className="hover:no-underline py-4 cursor-pointer min-h-11">
            <span className="text-xs font-bold uppercase tracking-wider text-text">Advanced Settings (Floating Rate & Moratorium)</span>
          </AccordionTrigger>
          <AccordionContent className="pb-6 space-y-6">
            {/* Floating Rate Stress Test */}
            <div className="space-y-4">
              <Checkbox
                id="enable-floating"
                label="Floating Rate Stress Test"
                checked={showFloatingRate}
                onChange={() => toggleSection("floatingRate")}
              />
              {showFloatingRate && (
                <div className="pt-2 sm:pl-6 space-y-2">
                  <SliderField
                    id="floating-delta"
                    label="Interest Rate Delta (±%)"
                    min={-3}
                    max={3}
                    step={0.25}
                    value={inputs.floatingRateDelta || 0}
                    onChange={(val) => setInputs({ floatingRateDelta: val })}
                    format={(v) => `${v > 0 ? "+" : ""}${v}%`}
                  />
                  <p className="text-xs text-text-muted leading-relaxed">
                    Test how your EMI changes if the interest rate increases or decreases due to market changes.
                  </p>
                </div>
              )}
            </div>

            {/* Moratorium Period */}
            <div className="space-y-4 pt-4 border-t border-border/50">
              <Checkbox
                id="enable-moratorium"
                label="Moratorium / Repayment Holiday Period"
                checked={showMoratorium}
                onChange={() => toggleSection("moratorium")}
              />
              {showMoratorium && (
                <div className="pt-2 sm:pl-6 space-y-4">
                  <ToolInput
                    label="Moratorium Duration (Months)"
                    type="number"
                    inputMode="numeric"
                    className="tabular-nums"
                    value={localMoratoriumMonths}
                    error={errors.moratorium}
                    onChange={handleMoratoriumChange}
                    onFocus={() => { focusedFieldRef.current = 'moratorium'; }}
                    onBlur={() => {
                      focusedFieldRef.current = null;
                      if (debounceTimersRef.current.moratorium) {
                        clearTimeout(debounceTimersRef.current.moratorium);
                        delete debounceTimersRef.current.moratorium;
                      }
                      commitMoratoriumMonths(localMoratoriumMonths);
                    }}
                    description="0 to 60 months"
                  />
                  <fieldset className="space-y-2">
                    <legend className="text-xs font-bold uppercase tracking-wider text-text-muted">
                      Moratorium Interest Handling
                    </legend>
                    <div className="flex flex-col sm:flex-row gap-2 sm:gap-4">
                      <label
                        htmlFor="moratorium-interest-only"
                        className="flex items-center gap-2.5 min-h-11 px-3 py-2 rounded-xl border border-border bg-surface text-xs font-bold text-text cursor-pointer hover:bg-elevated transition-colors"
                      >
                        <input 
                          id="moratorium-interest-only"
                          type="radio"
                          name="moratorium-type"
                          checked={(inputs.moratorium?.type ?? "interest-only") === "interest-only"}
                          onChange={() => setInputs({ 
                            moratorium: { 
                              months: inputs.moratorium?.months ?? 3, 
                              type: "interest-only" 
                            } 
                          })}
                          className="accent-blue w-4 h-4 shrink-0"
                        />
                        <span>Interest Only (Pay interest monthly)</span>
                      </label>
                      <label
                        htmlFor="moratorium-full"
                        className="flex items-center gap-2.5 min-h-11 px-3 py-2 rounded-xl border border-border bg-surface text-xs font-bold text-text cursor-pointer hover:bg-elevated transition-colors"
                      >
                        <input 
                          id="moratorium-full"
                          type="radio"
                          name="moratorium-type"
                          checked={inputs.moratorium?.type === "full"}
                          onChange={() => setInputs({ 
                            moratorium: { 
                              months: inputs.moratorium?.months ?? 3, 
                              type: "full" 
                            } 
                          })}
                          className="accent-blue w-4 h-4 shrink-0"
                        />
                        <span>Full Moratorium (Capitalize interest)</span>
                      </label>
                    </div>
                  </fieldset>
                </div>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
