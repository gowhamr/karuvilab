"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { ToolInput } from "@/components/ui/ToolInput";
import { Checkbox } from "@/components/ui/Checkbox";
import { useEmiStore } from "@/src/features/emi-calculator/store";
import { formatCurrency } from "@/src/features/calculators/emi";
import { EmiResult } from "@/src/lib/emi-calculations";
import { Zap, Copy, Check, ShieldCheck, ChevronDown, ChevronUp, Info } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { copyToClipboard } from "@/src/lib/clipboard";
import { ClipboardFallbackModal } from "@/components/ui/ClipboardFallbackModal";

interface PrepaymentSectionProps {
  result?: EmiResult | null;
}

export function PrepaymentSection({ result }: PrepaymentSectionProps) {
  const inputs = useEmiStore(state => state.inputs);
  const setInputs = useEmiStore(state => state.setInputs);
  const showPrepayment = useEmiStore(state => state.showPrepayment);
  const toggleSection = useEmiStore(state => state.toggleSection);
  const [copied, setCopied] = useState(false);
  const [fallbackReport, setFallbackReport] = useState<string | null>(null);
  const [showMilestones, setShowMilestones] = useState(true);
  const { toast } = useToast();

  const [localExtraAmount, setLocalExtraAmount] = useState<string>(() => String(inputs.recurringPrepayment?.amount ?? 0));
  const [localStartMonth, setLocalStartMonth] = useState<string>(() => String(inputs.recurringPrepayment?.startMonth ?? 1));
  const [errors, setErrors] = useState<{ extra?: string | undefined; start?: string | undefined }>({});
  const focusedFieldRef = useRef<'extra' | 'start' | null>(null);
  const timersRef = useRef<{
    extra?: ReturnType<typeof setTimeout>;
    start?: ReturnType<typeof setTimeout>;
    copied?: ReturnType<typeof setTimeout>;
  }>({});

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      if (timers.extra) clearTimeout(timers.extra);
      if (timers.start) clearTimeout(timers.start);
      if (timers.copied) clearTimeout(timers.copied);
    };
  }, []);

  useEffect(() => {
    if (focusedFieldRef.current === 'extra') return;
    const amt = inputs.recurringPrepayment?.amount ?? 0;
    setLocalExtraAmount(prev => (parseFloat(prev) === amt ? prev : String(amt)));
  }, [inputs.recurringPrepayment?.amount]);

  useEffect(() => {
    if (focusedFieldRef.current === 'start') return;
    const start = inputs.recurringPrepayment?.startMonth ?? 1;
    setLocalStartMonth(prev => (parseInt(prev, 10) === start ? prev : String(start)));
  }, [inputs.recurringPrepayment?.startMonth]);

  const commitRecurring = useCallback((amountStr: string, startStr: string) => {
    const parsedAmt = parseFloat(amountStr);
    const parsedStart = parseInt(startStr, 10);
    const nextAmt =
      Number.isFinite(parsedAmt) && parsedAmt >= 0 && parsedAmt <= 100000000
        ? parsedAmt
        : (inputs.recurringPrepayment?.amount ?? 0);
    const nextStart =
      Number.isFinite(parsedStart) && parsedStart >= 1 && parsedStart <= 600
        ? parsedStart
        : (inputs.recurringPrepayment?.startMonth ?? 1);
    setLocalExtraAmount(String(nextAmt));
    setLocalStartMonth(String(nextStart));
    setErrors({});
    setInputs({
      recurringPrepayment: {
        amount: nextAmt,
        startMonth: nextStart,
      },
    });
  }, [inputs.recurringPrepayment?.amount, inputs.recurringPrepayment?.startMonth, setInputs]);

  const handleExtraAmountChange = (val: string) => {
    setLocalExtraAmount(val);
    if (val === "") {
      setErrors(prev => ({ ...prev, extra: undefined }));
      return;
    }
    const amt = parseFloat(val);
    if (isNaN(amt) || amt < 0 || amt > 100000000) {
      setErrors(prev => ({ ...prev, extra: "Enter between ₹0 and ₹10 Cr per month." }));
      return;
    }
    setErrors(prev => ({ ...prev, extra: undefined }));
    if (timersRef.current.extra) clearTimeout(timersRef.current.extra);
    timersRef.current.extra = setTimeout(() => {
      const latestStart = useEmiStore.getState().inputs.recurringPrepayment?.startMonth ?? 1;
      setInputs({
        recurringPrepayment: {
          amount: amt,
          startMonth: latestStart,
        },
      });
    }, 300);
  };

  const handleStartMonthChange = (val: string) => {
    setLocalStartMonth(val);
    if (val === "") {
      setErrors(prev => ({ ...prev, start: undefined }));
      return;
    }
    const start = parseInt(val, 10);
    if (isNaN(start) || start < 1 || start > 600) {
      setErrors(prev => ({ ...prev, start: "Enter a start month between 1 and 600." }));
      return;
    }
    setErrors(prev => ({ ...prev, start: undefined }));
    if (timersRef.current.start) clearTimeout(timersRef.current.start);
    timersRef.current.start = setTimeout(() => {
      const latestAmt = useEmiStore.getState().inputs.recurringPrepayment?.amount ?? 0;
      setInputs({
        recurringPrepayment: {
          amount: latestAmt,
          startMonth: start,
        },
      });
    }, 300);
  };

  const savings = result?.savings;
  const extraAmount = inputs.recurringPrepayment?.amount || 0;
  const baseEmi = result?.monthlyEmi || 0;
  const totalMonthlyOutflow = baseEmi + extraAmount;
  const originalMonths = inputs.tenureMonths || 0;
  const effectiveMonths = result?.effectiveTenure || originalMonths;

  // Calculate Year-by-Year outstanding balance milestones
  const yearlyMilestones = React.useMemo(() => {
    if (!result?.schedule || result.schedule.length === 0) return [];
    const milestones: Array<{ label: string; balance: number; month: number }> = [];
    
    // Group by years (month 12, 24, 36...)
    for (let yr = 1; yr <= Math.ceil(effectiveMonths / 12); yr++) {
      const targetMonth = yr * 12;
      const entry = result.schedule.find(e => e.month === Math.min(targetMonth, effectiveMonths));
      if (entry) {
        milestones.push({
          label: `Year ${yr}`,
          balance: entry.balance,
          month: entry.month,
        });
      }
    }

    // Final month payoff
    const lastEntry = result.schedule[result.schedule.length - 1];
    if (lastEntry && (milestones.length === 0 || milestones[milestones.length - 1]?.month !== lastEntry.month)) {
      milestones.push({
        label: `Month ${lastEntry.month} (Payoff)`,
        balance: 0,
        month: lastEntry.month,
      });
    }

    return milestones;
  }, [result?.schedule, effectiveMonths]);

  // Format years & months helper
  const formatDuration = (months: number) => {
    const yrs = Math.floor(months / 12);
    const mos = months % 12;
    const yrLabel = yrs === 1 ? "year" : "years";
    const moLabel = mos === 1 ? "month" : "months";
    if (yrs === 0) return `${mos} ${moLabel}`;
    if (mos === 0) return `${yrs} ${yrLabel}`;
    return `${yrs} yr ${mos} mo`;
  };

  const handleCopyReport = async () => {
    if (!result) return;
    const timeSavedStr = savings ? formatDuration(savings.months) : '0 months';
    const newDurationStr = formatDuration(effectiveMonths);
    const originalDurationStr = formatDuration(originalMonths);

    let text = `Loan Prepayment & Early Payoff Report\n`;
    text += `==========================================\n\n`;
    text += `- Loan Amount: ${formatCurrency(inputs.loanAmount)}\n`;
    text += `- Interest Rate: ${inputs.interestRate}% p.a.\n`;
    text += `- Original Tenure: ${originalDurationStr} (${originalMonths} months)\n`;
    text += `- Normal Monthly EMI: ${formatCurrency(baseEmi)}\n`;
    text += `- Extra Monthly Prepayment: ${formatCurrency(extraAmount)}\n`;
    text += `- Total Monthly Outflow: ${formatCurrency(totalMonthlyOutflow)}\n\n`;

    text += `--- Comparison Summary ---\n`;
    text += `- Without Extra Payment:\n`;
    text += `  - Monthly EMI: ${formatCurrency(baseEmi)}\n`;
    text += `  - Duration: ${originalDurationStr}\n`;
    text += `  - Total Repayment: ${formatCurrency(inputs.loanAmount + (result.totalInterest + (savings?.interest || 0)))}\n`;
    text += `  - Total Interest: ${formatCurrency(result.totalInterest + (savings?.interest || 0))}\n\n`;

    text += `- With ${formatCurrency(extraAmount)} Extra Every Month:\n`;
    text += `  - Total Monthly Payment: ${formatCurrency(totalMonthlyOutflow)}\n`;
    text += `  - Loan Finishes In: ${newDurationStr} (${effectiveMonths} months)\n`;
    text += `  - Total Repayment: ${formatCurrency(result.totalPayment)}\n`;
    text += `  - Total Interest: ${formatCurrency(result.totalInterest)}\n`;
    text += `  - Interest Saved: ${formatCurrency(savings?.interest || 0)}\n`;
    text += `  - Time Saved: ${timeSavedStr} (${savings?.months || 0} months)\n\n`;

    if (yearlyMilestones.length > 0) {
      text += `--- Year-by-Year Outstanding Balance ---\n`;
      yearlyMilestones.forEach(m => {
        text += `- ${m.label}: ${formatCurrency(m.balance)}\n`;
      });
      text += `\n`;
    }

    text += `Generated via KaruviLab (Offline & Private Browser Tool)`;

    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      toast("Payoff report copied to clipboard!");
      if (timersRef.current.copied) clearTimeout(timersRef.current.copied);
      timersRef.current.copied = setTimeout(() => setCopied(false), 2000);
    } else {
      setFallbackReport(text);
    }
  };

  return (
    <div className="bg-surface border border-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Checkbox
          id="enable-prepayment"
          label="Prepayment & Early Payoff Simulator"
          checked={showPrepayment}
          onChange={() => toggleSection('prepayment')}
        />
        {showPrepayment && savings && (savings.interest > 0 || savings.months > 0) && (
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-success/10 border border-success/20 rounded-full text-xs font-bold text-success tabular-nums"
          >
            <Zap className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Saves {formatCurrency(savings.interest)} &amp; {formatDuration(savings.months)}</span>
          </div>
        )}
      </div>

      {showPrepayment && (
        <div className="space-y-6 pt-4 border-t border-border/60">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
            <ToolInput
              label="Recurring Extra Monthly Payment"
              type="number"
              inputMode="numeric"
              className="tabular-nums"
              value={localExtraAmount}
              error={errors.extra}
              onChange={handleExtraAmountChange}
              onFocus={() => { focusedFieldRef.current = 'extra'; }}
              onBlur={() => {
                focusedFieldRef.current = null;
                if (timersRef.current.extra) {
                  clearTimeout(timersRef.current.extra);
                  delete timersRef.current.extra;
                }
                commitRecurring(localExtraAmount, localStartMonth);
              }}
              description="Extra monthly amount toward principal"
            />
            <ToolInput
              label="Start Prepayments from Month"
              type="number"
              inputMode="numeric"
              className="tabular-nums"
              value={localStartMonth}
              error={errors.start}
              onChange={handleStartMonthChange}
              onFocus={() => { focusedFieldRef.current = 'start'; }}
              onBlur={() => {
                focusedFieldRef.current = null;
                if (timersRef.current.start) {
                  clearTimeout(timersRef.current.start);
                  delete timersRef.current.start;
                }
                commitRecurring(localExtraAmount, localStartMonth);
              }}
              description="Month number to start (default: 1)"
            />
          </div>

          {/* Comparative Impact Cards */}
          {savings && (savings.interest > 0 || savings.months > 0) && (
            <div
              aria-live="polite"
              aria-atomic="false"
              className="space-y-4 bg-elevated/50 border border-border/80 rounded-2xl p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-text">
                  <ShieldCheck className="w-4 h-4 text-success" aria-hidden="true" />
                  <span className="text-xs font-bold uppercase tracking-wider">Early Payoff Impact Analysis</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 py-2 rounded-xl bg-surface border border-border hover:border-blue text-xs font-bold text-text-muted hover:text-text transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  title="Copy full comparison report"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{copied ? "Copied" : "Copy Report"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-xs tabular-nums">
                {/* Without Prepayment */}
                <div className="p-3.5 bg-surface rounded-xl border border-border space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-text-muted border-b border-border/60 pb-2">
                    <span className="font-bold uppercase text-xs">Standard Loan</span>
                    <span className="font-mono">{formatDuration(originalMonths)}</span>
                  </div>
                  <div className="flex justify-between gap-2 text-text-muted">
                    <span>Monthly EMI:</span>
                    <strong className="text-text font-mono">{formatCurrency(baseEmi)}</strong>
                  </div>
                  <div className="flex justify-between gap-2 text-text-muted">
                    <span>Total Interest:</span>
                    <strong className="text-text font-mono">
                      {formatCurrency(result?.totalInterest ? result.totalInterest + savings.interest : 0)}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2 text-text-muted">
                    <span>Total Payment:</span>
                    <strong className="text-text font-mono">
                      {formatCurrency(inputs.loanAmount + (result?.totalInterest ? result.totalInterest + savings.interest : 0))}
                    </strong>
                  </div>
                </div>

                {/* With Extra Prepayment */}
                <div className="p-3.5 bg-success/5 rounded-xl border border-success/20 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-success border-b border-success/20 pb-2">
                    <span className="font-bold uppercase text-xs">With +{formatCurrency(extraAmount)}/mo</span>
                    <span className="font-mono font-bold">{formatDuration(effectiveMonths)}</span>
                  </div>
                  <div className="flex justify-between gap-2 text-text-muted">
                    <span>Total Monthly:</span>
                    <strong className="text-text font-mono">{formatCurrency(totalMonthlyOutflow)}</strong>
                  </div>
                  <div className="flex justify-between gap-2 text-text-muted">
                    <span>Interest Saved:</span>
                    <strong className="text-success font-mono font-bold">-{formatCurrency(savings.interest)}</strong>
                  </div>
                  <div className="flex justify-between gap-2 text-text-muted">
                    <span>Time Saved:</span>
                    <strong className="text-success font-mono font-bold">-{formatDuration(savings.months)} ({savings.months} mo)</strong>
                  </div>
                </div>
              </div>

              {/* Year-by-Year Milestones Accordion */}
              {yearlyMilestones.length > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    aria-expanded={showMilestones}
                    aria-controls="prepayment-yearly-milestones"
                    onClick={() => setShowMilestones(!showMilestones)}
                    className="w-full min-h-11 flex items-center justify-between text-left text-xs font-semibold text-text-muted hover:text-text transition-colors py-2 px-1 cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <span>Year-by-Year Outstanding Balance with Prepayment</span>
                    {showMilestones ? <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" /> : <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  </button>

                  {showMilestones && (
                    <div id="prepayment-yearly-milestones" className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                      {yearlyMilestones.map((m, idx) => (
                        <div key={idx} className="p-2.5 bg-surface border border-border/80 rounded-xl space-y-0.5 tabular-nums">
                          <span className="text-xs font-bold uppercase text-text-muted block">{m.label}</span>
                          <strong className="text-xs font-bold text-text font-mono block">
                            {m.balance > 0 ? formatCurrency(m.balance) : `${formatCurrency(0)} (Closed)`}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="p-3.5 bg-elevated/40 border border-border rounded-xl flex items-start gap-2.5">
            <Info className="w-4 h-4 text-blue shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs text-text-muted leading-relaxed">
              <strong className="text-text">How it works:</strong> For reducing-balance loans, interest is calculated solely on the outstanding principal. Paying an extra amount directly lowers that principal earlier, which curbs future compounding interest and shortens your repayment timeline.
            </p>
          </div>
        </div>
      )}
      <ClipboardFallbackModal
        isOpen={fallbackReport !== null}
        text={fallbackReport || ""}
        title="Copy Payoff Report"
        onClose={() => setFallbackReport(null)}
      />
    </div>
  );
}
