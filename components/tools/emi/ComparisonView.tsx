"use client";

import React, { useMemo, useState } from "react";
import { X, Plus, ArrowRightLeft } from "lucide-react";
import { useEmiStore } from "@/src/features/emi-calculator/store";
import { calculateDeterministicEmi, formatCurrency } from "@/src/features/calculators/emi";
import { EmptyState } from "@/components/system/EmptyState";
import { cn } from "@/src/lib/utils";

export function ComparisonView() {
  const comparisonList = useEmiStore(state => state.comparisonList);
  const removeFromComparison = useEmiStore(state => state.removeFromComparison);
  const addToComparison = useEmiStore(state => state.addToComparison);
  const clearComparison = useEmiStore(state => state.clearComparison);
  const [confirmClear, setConfirmClear] = useState(false);

  const comparisonData = useMemo(() => {
    return comparisonList.flatMap(item => {
      const res = calculateDeterministicEmi({
        loanAmount: item.config.loanAmount,
        annualInterestRate: item.config.interestRate,
        tenureMonths: item.config.tenureMonths,
        prepayments: item.config.prepayments,
        recurringPrepayment: item.config.recurringPrepayment,
        moratorium: item.config.moratorium,
        floatingRateDelta: item.config.floatingRateDelta,
      });
      if (!res.success) return [];
      return [{
        ...item,
        emi: res.data.monthlyEmi,
        totalInterest: res.data.totalInterest,
        totalPayment: res.data.totalPayment,
        tenure: res.data.effectiveTenureMonths,
        effectiveRate: res.data.effectiveRate,
      }];
    });
  }, [comparisonList]);

  if (comparisonList.length === 0) {
    return (
      <div className="bg-surface border border-border rounded-2xl p-6">
        <EmptyState
          icon={<ArrowRightLeft className="w-7 h-7" aria-hidden="true" />}
          title="Compare Loan Offers Side-by-Side"
          description="Pin your current loan parameters and tweak interest rates, tenures, or prepayments to compare up to 4 offers cleanly."
          cta={{
            label: "Pin Current Plan to Compare",
            onClick: addToComparison,
          }}
        />
      </div>
    );
  }

  const minEmi = Math.min(...comparisonData.map(d => d.emi));
  const minInterest = Math.min(...comparisonData.map(d => d.totalInterest));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ArrowRightLeft className="w-4 h-4 text-blue" aria-hidden="true" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-text">Scenario Comparison</h3>
        </div>
        <div className="flex items-center gap-2">
          {confirmClear ? (
            <>
              <button
                type="button"
                onClick={() => {
                  clearComparison();
                  setConfirmClear(false);
                }}
                className="min-h-11 px-3 py-2 rounded-lg text-xs font-bold bg-error text-white hover:bg-error/90 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                Confirm Clear All
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-11 px-3 py-2 rounded-lg text-xs font-bold bg-elevated border border-border text-text-muted hover:text-text transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-11 px-3 py-2 rounded-lg text-xs font-bold text-error hover:bg-error/10 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {comparisonData.map((d) => (
          <div key={d.id} className="bg-surface border border-border rounded-2xl p-5 relative overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={() => removeFromComparison(d.id)}
              aria-label={`Remove ${d.name} from comparison`}
              title={`Remove ${d.name}`}
              className="absolute top-1.5 right-1.5 min-w-11 min-h-11 flex items-center justify-center bg-elevated/80 hover:bg-error/10 rounded-xl text-text-muted hover:text-error transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="space-y-4">
              <div className="pr-11">
                <p className="text-xs font-bold uppercase tracking-wider text-blue mb-0.5">Scenario</p>
                <p className="text-sm font-bold text-text truncate" title={d.name}>{d.name}</p>
              </div>

              <div className="space-y-3">
                <MetricItem 
                  label="Monthly EMI" 
                  value={formatCurrency(d.emi)} 
                  isBest={d.emi === minEmi}
                  diff={d.emi - minEmi}
                />
                <MetricItem 
                  label="Total Interest" 
                  value={formatCurrency(d.totalInterest)} 
                  isBest={d.totalInterest === minInterest}
                  diff={d.totalInterest - minInterest}
                />
                <MetricItem 
                  label="Total Payment" 
                  value={formatCurrency(d.totalPayment)} 
                />
                <MetricItem 
                  label="Tenure" 
                  value={`${d.tenure} ${d.tenure === 1 ? 'Month' : 'Months'} (${(d.tenure / 12).toFixed(1)} Yrs)`} 
                />
              </div>

              <dl className="pt-3 border-t border-border/60 grid grid-cols-2 gap-2 text-xs font-medium text-text-muted">
                <div>
                  <dt className="text-xs uppercase text-text-muted">Principal</dt>
                  <dd className="text-text font-bold text-xs tabular-nums">{formatCurrency(d.config.loanAmount)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-text-muted">Effective Rate</dt>
                  <dd className="text-text font-bold text-xs tabular-nums">{d.effectiveRate}%</dd>
                </div>
              </dl>
            </div>
          </div>
        ))}

        {comparisonList.length < 4 && (
          <button
            type="button"
            onClick={addToComparison}
            className="border-2 border-dashed border-border rounded-2xl flex flex-col items-center justify-center p-6 gap-2 text-text-muted hover:border-blue hover:text-blue hover:bg-blue/5 transition-colors group cursor-pointer min-h-40 outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <div className="w-9 h-9 rounded-full bg-elevated flex items-center justify-center group-hover:bg-blue group-hover:text-white transition-colors">
              <Plus className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider">Add Current Plan</span>
          </button>
        )}
      </div>
    </div>
  );
}

function MetricItem({ label, value, isBest, diff }: { label: string, value: string, isBest?: boolean, diff?: number }) {
  return (
    <dl className="space-y-0.5">
      <dt className="text-xs font-bold text-text-muted uppercase tracking-wider">{label}</dt>
      <dd className={cn("text-base font-bold tabular-nums", isBest ? "text-success" : "text-text")}>
        {value}
      </dd>
      {diff !== undefined && diff > 0 && (
        <dd className="text-xs font-semibold text-warning tabular-nums">
          +{formatCurrency(diff)} diff
        </dd>
      )}
    </dl>
  );
}
