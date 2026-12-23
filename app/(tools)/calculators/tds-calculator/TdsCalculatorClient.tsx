'use client';

import React, { useState, useMemo } from 'react';
import { Percent, Info, Building, User } from 'lucide-react';
import { m } from 'framer-motion';
import { cn, formatCurrency } from '@/src/lib/utils';
import { MetricCard } from '@/components/ui/MetricCard';
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

interface TDSSection {
  code: string;
  description: string;
  threshold: number;
  rateInd: number;
  rateComp: number;
  excessOnly?: boolean;
}

const SECTIONS: TDSSection[] = [
  { code: '194A', description: 'Interest (Bank FD, etc.)', threshold: 40000, rateInd: 10, rateComp: 10 },
  { code: '194C', description: 'Payment to Contractors (Single)', threshold: 30000, rateInd: 1, rateComp: 2 },
  { code: '194C_AGG', description: 'Payment to Contractors (Aggregate)', threshold: 100000, rateInd: 1, rateComp: 2 },
  { code: '194H', description: 'Commission or Brokerage', threshold: 15000, rateInd: 2, rateComp: 2 },
  { code: '194I_A', description: 'Rent (Plant & Machinery)', threshold: 240000, rateInd: 2, rateComp: 2 },
  { code: '194I_B', description: 'Rent (Land, Building, Furniture)', threshold: 240000, rateInd: 10, rateComp: 10 },
  { code: '194J_A', description: 'Professional Fees', threshold: 30000, rateInd: 10, rateComp: 10 },
  { code: '194J_B', description: 'Technical Fees / Royalty / Call Center', threshold: 30000, rateInd: 2, rateComp: 2 },
  { code: '194Q', description: 'Purchase of Goods (on excess over ₹50L)', threshold: 5000000, rateInd: 0.1, rateComp: 0.1, excessOnly: true },
];

export default function TdsCalculatorClient() {
  const [sectionCode, setSectionCode] = useState<string>('194J_A');
  const [amountInput, setAmountInput] = useState<string>('50000');
  const [isCompany, setIsCompany] = useState<boolean>(false);
  const [hasPan, setHasPan] = useState<boolean>(true);

  const activeSection = useMemo(() => SECTIONS.find(s => s.code === sectionCode) || SECTIONS[0]!, [sectionCode]);

  const parsedAmount = useMemo(() => {
    const n = parseFloat(amountInput);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(n, 1000000000000);
  }, [amountInput]);

  const result = useMemo(() => {
    let rate = isCompany ? activeSection.rateComp : activeSection.rateInd;
    if (!hasPan) {
      rate = Math.max(rate, 20);
    }

    const tdsApplicable = parsedAmount > activeSection.threshold;
    const taxableBase = activeSection.excessOnly
      ? Math.max(0, parsedAmount - activeSection.threshold)
      : parsedAmount;
    const tdsAmount = tdsApplicable ? (taxableBase * rate) / 100 : 0;
    const netAmount = parsedAmount - tdsAmount;

    return {
      rate,
      tdsApplicable,
      tdsAmount,
      netAmount,
    };
  }, [parsedAmount, isCompany, hasPan, activeSection]);

  const inputContent = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-2">
          <Percent className="w-3.5 h-3.5" aria-hidden="true" /> Payment Details
        </h3>
      </div>

      <div className="space-y-6">
        <div className="space-y-3">
          <label htmlFor="tds-section-select" className="text-xs font-bold text-text-3 block">
            Nature of Payment (Section)
          </label>
          <select
            id="tds-section-select"
            value={sectionCode}
            onChange={(e) => setSectionCode(e.target.value)}
            className="w-full min-h-11 bg-bg border border-border rounded-2xl p-4 text-sm font-bold text-text focus:ring-2 focus:ring-border-focus outline-none transition-all appearance-none cursor-pointer"
          >
            {SECTIONS.map(s => (
              <option key={s.code} value={s.code}>
                Sec {s.code.split('_')[0]} — {s.description}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3">
          <label htmlFor="tds-amount-input" className="text-xs font-bold text-text-3 block">
            Payment Amount
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-text-muted" aria-hidden="true">₹</span>
            <input
              id="tds-amount-input"
              type="number"
              min={0}
              max={1000000000000}
              step="any"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full min-h-11 bg-bg border border-border rounded-2xl py-4 pl-10 pr-4 font-mono text-xl tabular-nums text-text focus:ring-2 focus:ring-border-focus outline-none transition-all"
            />
          </div>
          {Number(amountInput) > 1000000000000 && (
            <p role="alert" className="text-xs font-medium text-warning">
              Amount capped at ₹1,00,000 Cr maximum calculation bound.
            </p>
          )}
        </div>

        <div className="space-y-3 pt-2 border-t border-border/50">
          <span id="tds-payee-label" className="text-xs font-bold text-text-3 block">Payee Type (Deductee)</span>
          <div role="group" aria-labelledby="tds-payee-label" className="flex bg-bg border border-border rounded-2xl p-1">
            <button
              type="button"
              aria-pressed={!isCompany}
              onClick={() => setIsCompany(false)}
              className={cn(
                "flex-1 py-3 min-h-11 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                !isCompany ? "bg-surface text-primary shadow-sm ring-1 ring-border" : "text-text-muted hover:text-text"
              )}
            >
              <User className="w-4 h-4" aria-hidden="true" /> Individual / HUF
            </button>
            <button
              type="button"
              aria-pressed={isCompany}
              onClick={() => setIsCompany(true)}
              className={cn(
                "flex-1 py-3 min-h-11 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                isCompany ? "bg-surface text-primary shadow-sm ring-1 ring-border" : "text-text-muted hover:text-text"
              )}
            >
              <Building className="w-4 h-4" aria-hidden="true" /> Company / Firm
            </button>
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <label htmlFor="tds-pan-checkbox" className="flex items-center gap-3 min-h-11 cursor-pointer group p-4 bg-bg border border-border rounded-2xl">
            <input
              id="tds-pan-checkbox"
              type="checkbox"
              checked={hasPan}
              onChange={(e) => setHasPan(e.target.checked)}
              className="w-5 h-5 rounded text-primary focus:ring-border-focus border-border"
            />
            <div>
              <span className="text-sm font-bold text-text group-hover:text-primary transition-colors block">Valid PAN Provided</span>
              <span className="text-xs text-text-muted font-medium">Uncheck if payee has not submitted PAN (Sec 206AA).</span>
            </div>
          </label>
        </div>
      </div>
    </div>
  );

  const outputContent = (
    <div className="space-y-6" aria-live="polite">
      {!result.tdsApplicable && (
        <m.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="bg-success/10 border border-success/20 rounded-3xl p-6 flex gap-4 items-start"
        >
          <Info className="w-5 h-5 text-success shrink-0" aria-hidden="true" />
          <div>
            <p className="text-success text-sm font-black uppercase tracking-widest">
              No TDS Required
            </p>
            <p className="text-text-3 text-sm mt-1 leading-relaxed font-medium">
              The payment amount is within the annual exemption threshold of <strong className="text-text tabular-nums">₹{activeSection.threshold.toLocaleString("en-IN")}</strong> for this section.
            </p>
          </div>
        </m.div>
      )}

      <div className="grid grid-cols-2 gap-4 tabular-nums">
        <MetricCard
          label="TDS Rate Applied"
          value={`${result.rate}%`}
          className={cn("col-span-2", !hasPan && "bg-error/5 border-error/20 text-error")}
          sub={!hasPan ? "Higher rate due to absent PAN (Sec 206AA)" : activeSection.excessOnly ? "Applied only on amount exceeding ₹50,00,000" : undefined}
        />
        <MetricCard
          label="TDS Amount to Deduct"
          value={`- ${formatCurrency(result.tdsAmount)}`}
          className="bg-error/5 border-error/20 text-error"
        />
        <MetricCard
          label="Net Payable to Payee"
          value={formatCurrency(result.netAmount)}
          className="bg-success/10 border-success/30 text-success"
        />
      </div>

      <div className="space-y-6 pt-6 border-t border-border/50">
        <h4 className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-2">
          <Info className="w-3.5 h-3.5" aria-hidden="true" /> Section Details: {activeSection.code.split('_')[0]}
        </h4>

        <div className="space-y-4 font-mono text-sm tabular-nums">
          <div className="p-4 bg-bg border border-border rounded-2xl flex justify-between items-center text-text-3">
            <span>Description</span>
            <strong className="text-text text-right max-w-3/5">{activeSection.description}</strong>
          </div>
          <div className="p-4 bg-bg border border-border rounded-2xl flex justify-between items-center text-text-3">
            <span>Exemption Limit</span>
            <strong className="text-text">{formatCurrency(activeSection.threshold)}</strong>
          </div>
          <div className="p-4 bg-bg border border-border rounded-2xl flex justify-between items-center text-text-3">
            <span>Standard Rate (Ind/Comp)</span>
            <strong className="text-text">{activeSection.rateInd}% / {activeSection.rateComp}%</strong>
          </div>
        </div>

        <p className="text-xs font-medium text-text-muted leading-relaxed text-center italic mt-4">
          Note: Rates reflect statutory Indian resident TDS rules (incl. Oct 2024 Sec 194H 2% update). Surcharge and Health &amp; Education Cess (4%) do not apply to standard domestic non-salary payments.
        </p>
      </div>
    </div>
  );

  return (
    <ToolWorkspace
      layout="split"
      input={inputContent}
      output={outputContent}
    />
  );
}
