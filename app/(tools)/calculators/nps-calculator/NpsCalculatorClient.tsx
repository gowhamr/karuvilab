'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { TrendingUp, Briefcase, PiggyBank } from 'lucide-react';
import { formatCurrency } from '@/src/features/calculators/emi';
import { MetricCard } from '@/components/ui/MetricCard';
import { useUrlState } from '@/src/hooks/useUrlState';
import { ShareButton } from '@/components/ui/ShareButton';
import { SharedResultBanner } from '@/components/ui/SharedResultBanner';
import { QRModal } from '@/components/ui/QRModal';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';

interface NPSResult {
  yearsToRetirement: number;
  totalInvested: number;
  estimatedCorpus: number;
  lumpsum: number;
  annuityCorpus: number;
  monthlyPension: number;
}

function calculateNPS(
  age: number, 
  retireAge: number, 
  monthlyInv: number, 
  returnRate: number, 
  annuityRate: number, 
  annuityPercent: number
): NPSResult {
  const safeMonthly = Math.max(0, monthlyInv || 0);
  const years = Math.max(0, retireAge - age);
  const months = years * 12;
  const r = Math.max(0, returnRate || 0) / 100 / 12;

  const totalInvested = safeMonthly * months;
  const estimatedCorpus =
    months === 0
      ? 0
      : r === 0
        ? totalInvested
        : safeMonthly * ((Math.pow(1 + r, months) - 1) / r) * (1 + r);

  const annuityCorpus = estimatedCorpus * (annuityPercent / 100);
  const lumpsum = estimatedCorpus - annuityCorpus;
  const monthlyPension = (annuityCorpus * (annuityRate / 100)) / 12;

  return {
    yearsToRetirement: years,
    totalInvested: Math.round(totalInvested),
    estimatedCorpus: Math.round(estimatedCorpus),
    lumpsum: Math.round(lumpsum),
    annuityCorpus: Math.round(annuityCorpus),
    monthlyPension: Math.round(monthlyPension)
  };
}

export default function NpsCalculatorClient() {
  const { state, setState, shareUrl, hasParams } = useUrlState({
    defaults: { age: 30, retire: 60, monthly: 10000, returnRate: 10, annuityPct: 40, annuityRate: 6 },
    debounceMs: 400,
  });

  const age = state.age as number;
  const retireAge = state.retire as number;
  const monthlyInv = state.monthly as number;
  const returnRate = state.returnRate as number;
  const annuityPercent = state.annuityPct as number;
  const annuityRate = state.annuityRate as number;
  const [isQrOpen, setIsQrOpen] = useState(false);

  const setAge = useCallback((v: number) => setState({ age: v }), [setState]);
  const setRetireAge = useCallback((v: number) => setState({ retire: v }), [setState]);
  const setMonthlyInv = useCallback((v: number) => setState({ monthly: v }), [setState]);
  const setReturnRate = useCallback((v: number) => setState({ returnRate: v }), [setState]);
  const setAnnuityPercent = useCallback((v: number) => setState({ annuityPct: v }), [setState]);
  const setAnnuityRate = useCallback((v: number) => setState({ annuityRate: v }), [setState]);

  const result = useMemo(() => calculateNPS(age, retireAge, monthlyInv, returnRate, annuityRate, annuityPercent), 
    [age, retireAge, monthlyInv, returnRate, annuityRate, annuityPercent]);

  return (
    <div className="w-full space-y-8 pb-12">
      <SharedResultBanner hasParams={hasParams} toolName="NPS Calculator" />
      <QRModal url={shareUrl} isOpen={isQrOpen} onClose={() => setIsQrOpen(false)} />
      
      <ToolWorkspace
        className="pb-0 space-y-0"
        input={
          <div className="space-y-8">
            <h3 className="text-xs font-bold uppercase tracking-wider text-blue flex items-center gap-2">
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" /> Investment Details
            </h3>

            <div className="space-y-4">
              <label htmlFor="nps-monthly-inv" className="text-xs font-bold text-text-3 block">Monthly Investment</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-text-muted" aria-hidden="true">₹</span>
                <input
                  id="nps-monthly-inv"
                  type="number"
                  min={0}
                  value={monthlyInv || ''}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (num >= 0 && num <= 1000000000000) setMonthlyInv(num);
                  }}
                  className="w-full min-h-11 bg-bg border border-border rounded-2xl py-3.5 pl-10 pr-4 font-mono tabular-nums text-lg text-text focus-visible:ring-2 focus-visible:ring-border-focus focus:border-blue outline-none transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-3">
                <label htmlFor="nps-age" className="text-xs font-bold text-text-3 block">Current Age</label>
                <input
                  id="nps-age"
                  type="number"
                  min={18}
                  max={74}
                  value={age || ''}
                  onChange={(e) => setAge(Number(e.target.value) || 0)}
                  onBlur={() => setAge(Math.max(18, Math.min(retireAge - 1, age)))}
                  className="w-full min-h-11 bg-bg border border-border rounded-2xl py-3.5 px-4 font-mono tabular-nums text-lg text-center text-text focus-visible:ring-2 focus-visible:ring-border-focus focus:border-blue outline-none transition-colors"
                />
              </div>
              <div className="space-y-3">
                <label htmlFor="nps-retire-age" className="text-xs font-bold text-text-3 block">Retirement Age</label>
                <input
                  id="nps-retire-age"
                  type="number"
                  min={19}
                  max={75}
                  value={retireAge || ''}
                  onChange={(e) => setRetireAge(Number(e.target.value) || 0)}
                  onBlur={() => setRetireAge(Math.min(75, Math.max(age + 1, retireAge)))}
                  className="w-full min-h-11 bg-bg border border-border rounded-2xl py-3.5 px-4 font-mono tabular-nums text-lg text-center text-text focus-visible:ring-2 focus-visible:ring-border-focus focus:border-blue outline-none transition-colors"
                />
              </div>
            </div>

            <div className="space-y-3 border-t border-border/50 pt-6">
              <div className="flex justify-between">
                <label htmlFor="nps-return-rate" className="text-xs font-bold text-text-3 block">Expected Return</label>
                <span className="text-xs font-bold text-text-muted tabular-nums">{returnRate}% p.a.</span>
              </div>
              <input
                id="nps-return-rate"
                type="range"
                min={8} max={15} step={0.5}
                value={returnRate}
                onChange={(e) => setReturnRate(Number(e.target.value))}
                className="w-full h-2 bg-border rounded-full appearance-none cursor-pointer accent-blue"
              />
            </div>
          </div>
        }
        optionsPanel={
          <div className="space-y-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-blue flex items-center gap-2">
              <Briefcase className="w-3.5 h-3.5" aria-hidden="true" /> Post-Retirement Allocation
            </h3>

            <div className="space-y-3">
              <div className="flex justify-between">
                <label htmlFor="nps-annuity-pct" className="text-xs font-bold text-text-3 block">Annuity Purchase (Min 40%)</label>
                <span className="text-xs font-bold text-text-muted tabular-nums">{annuityPercent}%</span>
              </div>
              <input
                id="nps-annuity-pct"
                type="range"
                min={40} max={100} step={5}
                value={annuityPercent}
                onChange={(e) => setAnnuityPercent(Number(e.target.value))}
                className="w-full h-2 bg-border rounded-full appearance-none cursor-pointer accent-blue"
              />
            </div>

            <div className="space-y-3">
              <div className="flex justify-between">
                <label htmlFor="nps-annuity-rate" className="text-xs font-bold text-text-3 block">Expected Annuity Rate</label>
                <span className="text-xs font-bold text-text-muted tabular-nums">{annuityRate}% p.a.</span>
              </div>
              <input
                id="nps-annuity-rate"
                type="range"
                min={5} max={10} step={0.5}
                value={annuityRate}
                onChange={(e) => setAnnuityRate(Number(e.target.value))}
                className="w-full h-2 bg-border rounded-full appearance-none cursor-pointer accent-blue"
              />
            </div>
          </div>
        }
        output={
          <div className="space-y-6 relative h-full flex flex-col" aria-live="polite" aria-atomic="false">
            <div className="absolute -top-32 -right-32 w-64 h-64 blur-3xl opacity-[0.05] rounded-full transition-colors duration-300 bg-blue pointer-events-none" />
            
            <div className="text-center border-b border-border/50 pb-8 relative z-content">
              <p className="text-xs font-bold uppercase tracking-wider text-text-muted mb-2">Total Estimated Corpus</p>
              <span className="text-4xl sm:text-5xl md:text-6xl font-black text-text tracking-tighter tabular-nums block">{formatCurrency(result.estimatedCorpus)}</span>
            </div>

            <div className="grid grid-cols-2 gap-8 pt-4 relative z-content tabular-nums">
               <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-text-muted mb-1">Total Invested</p>
                  <span className="text-xl font-bold text-text-2">{formatCurrency(result.totalInvested)}</span>
               </div>
               <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-text-muted mb-1">Wealth Gained</p>
                  <span className="text-xl font-bold text-success">+{formatCurrency(result.estimatedCorpus - result.totalInvested)}</span>
               </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-auto pt-6 relative z-content">
              <MetricCard 
                label="Tax-Free Lumpsum (60%)" 
                value={formatCurrency(result.lumpsum)} 
                className="bg-blue/5 border-blue/20" 
                sub="Available for withdrawal at retirement"
              />
              <MetricCard 
                label="Estimated Monthly Pension" 
                value={formatCurrency(result.monthlyPension)} 
                className="bg-success/10 border-success/30 text-success" 
                sub="Taxable as per slab rate"
              />
            </div>

            <div className="flex justify-end pt-4 relative z-content">
              <ShareButton
                url={shareUrl}
                title={`NPS Corpus: ${formatCurrency(result.estimatedCorpus)} at retirement — KaruviLab`}
                onQrClick={() => setIsQrOpen(true)}
              />
            </div>
          </div>
        }
        infoPanel={
          <div className="bg-blue/5 border border-blue/20 rounded-3xl p-6 flex gap-4 items-start">
            <PiggyBank className="w-5 h-5 text-blue shrink-0" />
            <div>
              <p className="text-blue font-black uppercase tracking-widest text-sm">Tax Benefits</p>
              <ul className="text-text-3 text-sm mt-2 space-y-1 font-medium">
                <li>• Max <strong className="text-text">₹1.5 Lakhs</strong> deduction under Sec 80C.</li>
                <li>• Additional exclusive <strong className="text-text">₹50,000</strong> deduction under Sec 80CCD(1B).</li>
                <li>• At maturity, the 60% lumpsum withdrawal is completely tax-free.</li>
              </ul>
            </div>
          </div>
        }
      />
    </div>
  );
}
