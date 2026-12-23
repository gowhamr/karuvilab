"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useEmiStore } from "@/src/features/emi-calculator/store";
import { useSessionStore } from "@/src/store/useSessionStore";
import { SessionRestoredBanner } from "@/components/ui/SessionRestoredBanner";
import { SharedResultBanner } from "@/components/ui/SharedResultBanner";
import { ShareButton } from "@/components/ui/ShareButton";
import { QRModal } from "@/components/ui/QRModal";
import { useUrlState } from "@/src/hooks/useUrlState";
import {
  calculateDeterministicEmi,
  formatCurrency,
  EMI_URL_DEFAULTS,
  hasEmiUrlParams,
  parseEmiQueryParams,
  buildCanonicalEmiUrlPayload,
  isValidSavedEmiState,
  type EmiUrlPayload,
} from "@/src/features/calculators/emi";
import { EmiInputs } from "./EmiInputs";
import { PrepaymentSection } from "./PrepaymentSection";
import { AffordabilityPanel } from "./AffordabilityPanel";
import { AmortisationTable } from "./AmortisationTable";
import { AmortisationChart } from "./AmortisationChart";
import { ComparisonView } from "./ComparisonView";
import { ExportButtons } from "./ExportButtons";
import { SaveLoadScenarios } from "./SaveLoadScenarios";
import { MetricCard } from "@/components/ui/MetricCard";
import { CalculatorActionBar } from "@/components/ui/CalculatorActionBar";
import { Calculator, TrendingDown, Receipt, Calendar, Info, Sparkles, AlertCircle, ArrowRightLeft } from "lucide-react";
import { EmiInputs as EmiInputsType, EmiResult } from "@/src/lib/emi-calculations";

export default function EMICalculatorClient() {
  const searchParams = useSearchParams();
  const { setState: setUrlState } = useUrlState({
    defaults: { ...EMI_URL_DEFAULTS },
    debounceMs: 350,
  });

  const inputs = useEmiStore(state => state.inputs);
  const setInputs = useEmiStore(state => state.setInputs);
  const resetInputs = useEmiStore(state => state.resetInputs);
  const addToComparison = useEmiStore(state => state.addToComparison);
  const comparisonCount = useEmiStore(state => state.comparisonList.length);
  const showPrepayment = useEmiStore(state => state.showPrepayment);
  const showMoratorium = useEmiStore(state => state.showMoratorium);
  const showFloatingRate = useEmiStore(state => state.showFloatingRate);

  const saveState = useSessionStore(state => state.saveState);
  const loadState = useSessionStore(state => state.loadState);
  const clearState = useSessionStore(state => state.clearState);

  const [showRestoredBanner, setShowRestoredBanner] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [initialHasParams] = useState(() => hasEmiUrlParams(searchParams));

  const hasInitializedFromUrlRef = useRef(false);
  const hasCheckedSessionRef = useRef(false);
  const lastSyncedUrlPayloadRef = useRef<EmiUrlPayload | null>(null);
  const lastSavedJsonRef = useRef<string | null>(null);

  // Sync initial URL params (canonical or legacy aliases) to store once on mount
  useEffect(() => {
    if (hasInitializedFromUrlRef.current) return;
    hasInitializedFromUrlRef.current = true;

    const updates = parseEmiQueryParams(searchParams);
    if (Object.keys(updates).length > 0) {
      setInputs(updates);
      if (updates.floatingRateDelta && !useEmiStore.getState().showFloatingRate) {
        useEmiStore.getState().toggleSection('floatingRate');
      }
      if (updates.recurringPrepayment && !useEmiStore.getState().showPrepayment) {
        useEmiStore.getState().toggleSection('prepayment');
      }
    }
  }, [searchParams, setInputs]);

  // Sync valid store changes back to canonical URL keys only (no legacy alias duplication)
  useEffect(() => {
    if (!hasInitializedFromUrlRef.current) return;
    if (!isValidSavedEmiState(inputs)) return;

    const payload = buildCanonicalEmiUrlPayload(inputs);
    const prev = lastSyncedUrlPayloadRef.current;
    if (
      prev &&
      prev.amount === payload.amount &&
      prev.rate === payload.rate &&
      prev.tenure === payload.tenure &&
      prev.floating === payload.floating &&
      prev.prep_recurring === payload.prep_recurring &&
      prev.prep_start === payload.prep_start
    ) {
      return;
    }

    lastSyncedUrlPayloadRef.current = payload;
    setUrlState(payload);
  }, [inputs, setUrlState]);

  // Handle Hydration
  useEffect(() => {
    const unsub = useSessionStore.persist.onFinishHydration(() => {
      setIsHydrated(true);
    });
    if (useSessionStore.persist.hasHydrated()) {
      Promise.resolve().then(() => {
        setIsHydrated(true);
      });
    }
    return unsub;
  }, []);

  // Load state only once after hydration if no initial URL params were present
  useEffect(() => {
    if (!isHydrated || initialHasParams || hasCheckedSessionRef.current) return;
    hasCheckedSessionRef.current = true;

    const savedState = loadState<unknown>('emi-calculator');
    if (savedState) {
      if (isValidSavedEmiState(savedState)) {
        Promise.resolve().then(() => {
          setInputs(savedState);
          setShowRestoredBanner(true);
        });
      } else {
        clearState('emi-calculator');
      }
    }
  }, [isHydrated, initialHasParams, loadState, clearState, setInputs]);

  // Compute active inputs reflecting checkbox states
  const activeInputs = useMemo((): EmiInputsType => {
    return {
      loanAmount: Number.isFinite(inputs.loanAmount) ? inputs.loanAmount : 0,
      interestRate: Number.isFinite(inputs.interestRate) ? inputs.interestRate : 0,
      tenureMonths: Number.isFinite(inputs.tenureMonths) ? inputs.tenureMonths : 12,
      prepayments: showPrepayment ? (inputs.prepayments || []) : [],
      recurringPrepayment: (showPrepayment && inputs.recurringPrepayment && inputs.recurringPrepayment.amount > 0)
        ? inputs.recurringPrepayment
        : undefined,
      moratorium: (showMoratorium && inputs.moratorium && inputs.moratorium.months > 0)
        ? inputs.moratorium
        : undefined,
      floatingRateDelta: showFloatingRate ? (inputs.floatingRateDelta ?? 0) : 0,
    };
  }, [inputs, showPrepayment, showMoratorium, showFloatingRate]);

  // Pure deterministic calculation response
  const emiResponse = useMemo(() => {
    return calculateDeterministicEmi({
      loanAmount: activeInputs.loanAmount,
      annualInterestRate: activeInputs.interestRate,
      tenureMonths: activeInputs.tenureMonths,
      prepayments: activeInputs.prepayments,
      recurringPrepayment: activeInputs.recurringPrepayment,
      moratorium: activeInputs.moratorium,
      floatingRateDelta: activeInputs.floatingRateDelta,
    });
  }, [activeInputs]);

  // Baseline calculation without floating-rate delta for stress-test comparison
  const baselineEmiResponse = useMemo(() => {
    if (!activeInputs.floatingRateDelta) return null;
    return calculateDeterministicEmi({
      loanAmount: activeInputs.loanAmount,
      annualInterestRate: activeInputs.interestRate,
      tenureMonths: activeInputs.tenureMonths,
      prepayments: activeInputs.prepayments,
      recurringPrepayment: activeInputs.recurringPrepayment,
      moratorium: activeInputs.moratorium,
      floatingRateDelta: 0,
    });
  }, [activeInputs]);

  // Legacy result compatibility adapter for charts and tables
  const result: EmiResult | null = useMemo(() => {
    if (!emiResponse.success) return null;
    return {
      monthlyEmi: emiResponse.data.monthlyEmi,
      totalInterest: emiResponse.data.totalInterest,
      totalPayment: emiResponse.data.totalPayment,
      effectiveTenure: emiResponse.data.effectiveTenureMonths,
      savings: emiResponse.data.savings ? {
        interest: emiResponse.data.savings.interestSaved,
        months: emiResponse.data.savings.monthsSaved,
      } : undefined,
      schedule: emiResponse.data.monthlySchedule.map(m => ({
        month: m.month,
        year: m.year,
        emi: m.emi,
        principal: m.principalPaid,
        interest: m.interestPaid,
        prepayment: m.prepaymentPaid,
        balance: m.endingBalance,
        totalInterestPaid: m.totalInterestPaid,
        totalPrincipalPaid: m.totalPrincipalPaid,
      })),
    };
  }, [emiResponse]);

  useEffect(() => {
    if (!isHydrated || !isValidSavedEmiState(inputs)) return;
    const serialized = JSON.stringify(inputs);
    if (lastSavedJsonRef.current === serialized) return;
    lastSavedJsonRef.current = serialized;
    saveState('emi-calculator', inputs);
  }, [inputs, saveState, isHydrated]);

  // Canonical share URL
  const shareUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}?amount=${activeInputs.loanAmount}&rate=${activeInputs.interestRate}&tenure=${activeInputs.tenureMonths}${
        activeInputs.floatingRateDelta ? `&floating=${activeInputs.floatingRateDelta}` : ''
      }${
        activeInputs.recurringPrepayment?.amount ? `&prep_recurring=${activeInputs.recurringPrepayment.amount}&prep_start=${activeInputs.recurringPrepayment.startMonth}` : ''
      }`
    : `?amount=${activeInputs.loanAmount}&rate=${activeInputs.interestRate}&tenure=${activeInputs.tenureMonths}`;

  const summary = useMemo(() => {
    if (!emiResponse.success) return "";
    const data = emiResponse.data;
    let s = `EMI Calculator Summary\n`;
    s += `----------------------\n`;
    s += `Loan Amount: ${formatCurrency(activeInputs.loanAmount)}\n`;
    s += `Interest Rate: ${activeInputs.interestRate}%\n`;
    s += `Tenure: ${activeInputs.tenureMonths} Months (${(activeInputs.tenureMonths / 12).toFixed(1)} Years)\n`;
    
    if (activeInputs.floatingRateDelta) {
      s += `Floating Rate Delta: ${activeInputs.floatingRateDelta > 0 ? '+' : ''}${activeInputs.floatingRateDelta}%\n`;
    }
    
    if (activeInputs.moratorium) {
      s += `Moratorium: ${activeInputs.moratorium.months} Months (${activeInputs.moratorium.type})\n`;
    }

    s += `\nResults:\n`;
    s += `Monthly EMI: ${data.formattedMonthlyEmi}\n`;
    s += `Total Interest: ${data.formattedTotalInterest}\n`;
    s += `Total Payment: ${data.formattedTotalPayment}\n`;
    s += `Effective Tenure: ${data.effectiveTenureMonths} Months (${(data.effectiveTenureMonths / 12).toFixed(1)} Years)\n`;
    
    if (data.savings && (data.savings.interestSaved > 0 || data.savings.monthsSaved > 0)) {
      s += `\nSavings via Prepayment:\n`;
      s += `Interest Saved: ${data.savings.formattedInterestSaved}\n`;
      s += `Tenure Saved: ${data.savings.monthsSaved} Months\n`;
    }
    
    s += `\nGenerated via KaruviLab`;
    return s;
  }, [activeInputs, emiResponse]);

  const handleClearSession = () => {
    clearState('emi-calculator');
    resetInputs();
    setShowRestoredBanner(false);
  };

  const floatingDelta = activeInputs.floatingRateDelta ?? 0;
  const hasStressDelta = floatingDelta !== 0;

  return (
    <div className="relative space-y-8 sm:space-y-12 min-w-0 w-full pb-24">
      <SharedResultBanner hasParams={initialHasParams} toolName="EMI Calculator" />
      <QRModal url={shareUrl} isOpen={isQrOpen} onClose={() => setIsQrOpen(false)} />
      
      <SessionRestoredBanner 
        isVisible={showRestoredBanner}
        onClear={handleClearSession}
        onDismiss={() => setShowRestoredBanner(false)}
      />

      {/* Machine-readable savings outputs when prepayments are active */}
      {emiResponse.success && emiResponse.data.savings && (
        <div className="sr-only" aria-hidden="true">
          <output data-result-field="interest-saved">{emiResponse.data.savings.interestSaved}</output>
          <output data-result-field="months-saved">{emiResponse.data.savings.monthsSaved}</output>
        </div>
      )}
      
      {/* Top Section: Inputs & Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8 items-start min-w-0 w-full">
        <form
          data-tool="emi-calculator"
          onSubmit={(e) => e.preventDefault()}
          className="calculator-inputs lg:col-span-2 space-y-6 sm:space-y-8 min-w-0 w-full no-print"
        >
          <div className="bg-surface border border-border rounded-2xl sm:rounded-4xl p-4 sm:p-8 shadow-sm min-w-0 w-full">
            <h2 className="text-sm font-bold uppercase tracking-wider text-blue mb-6 flex items-center gap-2.5">
              <Calculator className="w-4 h-4" aria-hidden="true" />
              Loan Configuration
            </h2>
            <EmiInputs />
          </div>

          <PrepaymentSection result={result} />
          <AffordabilityPanel currentEmi={emiResponse.success ? emiResponse.data.monthlyEmi : 0} />
        </form>

        <div className="space-y-6 lg:sticky lg:top-8 min-w-0 w-full">
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 min-w-0 no-print">
            <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted truncate">Loan Summary</h2>
            <ShareButton
              url={shareUrl}
              title={`EMI for ${formatCurrency(activeInputs.loanAmount)} @ ${activeInputs.interestRate}%: ${emiResponse.success ? emiResponse.data.formattedMonthlyEmi : ''} — KaruviLab`}
              onQrClick={() => setIsQrOpen(true)}
            />
          </div>
          
          {emiResponse.success ? (
            <>
              <div className="space-y-4 sm:space-y-6 min-w-0 w-full">
                <MetricCard
                  label="Monthly EMI"
                  value={emiResponse.data.formattedMonthlyEmi}
                  icon={Receipt}
                  accent
                  dataResultField="monthly-emi"
                  trend={hasStressDelta ? {
                    value: `${floatingDelta > 0 ? '+' : ''}${floatingDelta}%`,
                    isPositive: floatingDelta < 0,
                    label: `Stress Test (${floatingDelta > 0 ? '+' : ''}${floatingDelta}%)`
                  } : undefined}
                  sub={hasStressDelta && baselineEmiResponse?.success
                    ? `Base ${baselineEmiResponse.data.formattedMonthlyEmi}`
                    : undefined}
                />

                <MetricCard
                  label="Total Interest"
                  value={emiResponse.data.formattedTotalInterest}
                  icon={TrendingDown}
                  className="bg-elevated/40"
                  dataResultField="total-interest"
                />
              </div>

              <MetricCard
                label="Total Payment (Principal + Interest)"
                value={emiResponse.data.formattedTotalPayment}
                icon={Calendar}
                dataResultField="total-payment"
              />

              <div className="p-4 sm:p-6 bg-blue/5 border border-blue/10 rounded-2xl sm:rounded-4xl space-y-2 relative overflow-hidden min-w-0 w-full">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-blue">
                    <Info className="w-4 h-4" aria-hidden="true" />
                    <span className="text-xs font-bold uppercase tracking-wider">Effective Tenure</span>
                  </div>
                  {emiResponse.data.savings && emiResponse.data.savings.monthsSaved > 0 && (
                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-success/10 border border-success/20 text-xs font-bold text-success">
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>Early Payoff</span>
                    </div>
                  )}
                </div>

                <output
                  data-result-field="effective-tenure"
                  aria-live="polite"
                  aria-atomic="true"
                  className="block text-2xl sm:text-3xl font-black text-text tabular-nums"
                >
                  {emiResponse.data.effectiveTenureMonths}{" "}
                  <span className="text-sm text-text-muted font-bold">
                    {emiResponse.data.effectiveTenureMonths === 1 ? "Month" : "Months"}
                  </span>
                  <span className="text-sm font-semibold text-text-muted ml-2">
                    ({(emiResponse.data.effectiveTenureMonths / 12).toFixed(1)} Years)
                  </span>
                </output>
                <p className="text-xs text-text-muted font-medium leading-relaxed">
                  {emiResponse.data.savings && emiResponse.data.savings.monthsSaved > 0 
                    ? `You will be completely debt-free ${(emiResponse.data.savings.monthsSaved / 12).toFixed(1)} years (${emiResponse.data.savings.monthsSaved} ${emiResponse.data.savings.monthsSaved === 1 ? 'month' : 'months'}) earlier!`
                    : (emiResponse.data.effectiveTenureMonths / 12 >= 1 
                        ? `${(emiResponse.data.effectiveTenureMonths / 12).toFixed(1)} years until debt-free.` 
                        : "Loan will be closed within a year.")}
                </p>
              </div>

              <div className="action-buttons no-print space-y-3">
                <CalculatorActionBar 
                  summary={summary}
                  toolId="emi-calculator"
                  historyLabel={`${formatCurrency(activeInputs.loanAmount)} @ ${activeInputs.interestRate}%`}
                  historyData={{ inputs: activeInputs, result }}
                />

                <button
                  type="button"
                  onClick={addToComparison}
                  disabled={comparisonCount >= 4}
                  className="w-full min-h-11 px-4 py-2.5 rounded-xl border border-border bg-elevated hover:bg-hover hover:border-blue text-xs font-bold uppercase tracking-wider text-text flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <ArrowRightLeft className="w-4 h-4 text-blue" aria-hidden="true" />
                  <span>
                    {comparisonCount >= 4
                      ? "Comparison Full (4/4 Plans)"
                      : comparisonCount > 0
                        ? `Add Current Plan to Compare (${comparisonCount}/4)`
                        : "Compare Current Loan Plan"}
                  </span>
                </button>
              </div>

              <div className="no-print pt-2">
                 <SaveLoadScenarios />
              </div>
            </>
          ) : (
            <div
              role="alert"
              aria-live="assertive"
              data-error-code={emiResponse.error.code}
              data-error-message={emiResponse.error.message}
              className="p-5 sm:p-6 rounded-2xl bg-error/5 border border-error/20 space-y-4 text-text min-w-0 w-full"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-error flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 min-w-0 flex-1">
                  <h3 className="font-bold text-sm sm:text-base text-error">
                    Calculation Error
                  </h3>
                  <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                    {emiResponse.error.message}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-error/10 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearSession}
                  className="min-h-11 px-4 py-2 rounded-xl text-xs font-semibold bg-elevated border border-border text-text hover:text-blue transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  Reset Defaults
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Comparison Section */}
      <div className="no-print min-w-0 w-full">
        <ComparisonView />
      </div>

      {/* Results & Visualization */}
      {result && (
        <div className="space-y-8 sm:space-y-12 min-w-0 w-full">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 sm:gap-12 items-start min-w-0 w-full">
            <div className="space-y-8 min-w-0 w-full">
              <AmortisationChart schedule={result.schedule} />
            </div>
            <div className="space-y-8 min-w-0 w-full">
              <div className="flex items-center justify-between no-print">
                 <h3 className="text-sm font-bold uppercase tracking-wider text-text">Reports & Export</h3>
                 <ExportButtons schedule={result.schedule} />
              </div>
              <AmortisationTable schedule={result.schedule} />
            </div>
          </div>
        </div>
      )}

      {/* Print-Only Summary & Header */}
      <div className="hidden print-only py-8 border-b-2 border-border mb-8 space-y-2">
         <h2 className="text-3xl font-black text-text">KaruviLab EMI Schedule Report</h2>
         <p className="text-xs text-text-muted font-bold uppercase tracking-wider">
           Principal: {formatCurrency(activeInputs.loanAmount)} · Rate: {activeInputs.interestRate}%{floatingDelta ? ` (${floatingDelta > 0 ? '+' : ''}${floatingDelta}% delta)` : ''} · Tenure: {activeInputs.tenureMonths} Months
         </p>
      </div>
    </div>
  );
}
