"use client";

import { useState, useMemo, useCallback } from "react";
import { MetricCard } from "@/components/ui/MetricCard";
import { SliderField } from "@/components/ui/SliderField";
import { formatINR, formatPercent } from "@/src/lib/calculator-utils";
import { CalculatorActionBar } from "@/components/ui/CalculatorActionBar";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useUrlState } from "@/src/hooks/useUrlState";
import { calculateCoreInterest, calculateLoanInterest, calculateRateUtility, calculateAdvanced } from "@/src/features/calculators/interest/engine";
import { CalculatorMode } from "@/src/features/calculators/interest/types";

const FMT_INR = (v: number) => formatINR(v);
const FMT_PERCENT = (v: number) => formatPercent(v, 2);

const GROUPS = [
  { id: 'core', label: 'Core Interest' },
  { id: 'loan', label: 'Loan Interest' },
  { id: 'rate', label: 'Rate Utilities' },
  { id: 'adv', label: 'Advanced' }
] as const;

type GroupId = typeof GROUPS[number]['id'];

const MODES: Record<GroupId, { id: CalculatorMode; label: string }[]> = {
  core: [
    { id: 'simple', label: 'Simple' },
    { id: 'daily', label: 'Daily' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'yearly', label: 'Yearly' }
  ],
  loan: [
    { id: 'flat', label: 'Flat Rate' },
    { id: 'reducing', label: 'Reducing Balance' },
    { id: 'amortization', label: 'Amortization' },
    { id: 'prepayment', label: 'Prepayment' }
  ],
  rate: [
    { id: 'find_rate', label: 'Find Rate' },
    { id: 'find_principal', label: 'Find Principal' },
    { id: 'find_time', label: 'Find Time' },
    { id: 'rule_of_72', label: 'Rule of 72' }
  ],
  adv: [
    { id: 'ear', label: 'Effective Rate' },
    { id: 'apr', label: 'APR' },
    { id: 'apy', label: 'APY' },
    { id: 'fv', label: 'Future Value' }
  ]
};

export default function InterestCalculatorClient() {
  const { state, setState, hasParams } = useUrlState({
    defaults: {
      group: 'core' as GroupId,
      mode: 'simple' as CalculatorMode,
      principal: 100000,
      rate: 10,
      time: 10, // General time: years, months, days based on mode
      interest: 10000, // For rate utilities
      fees: 0, // For APR
      frequency: 12, // Compounding frequency
      prepay: 0, // Prepayment amount
      prepayFreq: 12 // Prepayment frequency in months
    }
  });

  const group = state.group as GroupId;
  const mode = state.mode as CalculatorMode;
  const principal = state.principal as number;
  const rate = state.rate as number;
  const time = state.time as number;
  const interest = state.interest as number;
  const fees = state.fees as number;
  const frequency = state.frequency as number;
  const prepay = state.prepay as number;
  const prepayFreq = state.prepayFreq as number;
  const setGroup = useCallback((g: GroupId) => {
    setState({ group: g, mode: MODES[g][0]!.id });
  }, [setState]);

  const setMode = useCallback((m: CalculatorMode) => setState({ mode: m }), [setState]);
  const setPrincipal = useCallback((v: number) => setState({ principal: v }), [setState]);
  const setRate = useCallback((v: number) => setState({ rate: v }), [setState]);
  const setTime = useCallback((v: number) => setState({ time: v }), [setState]);
  const setInterest = useCallback((v: number) => setState({ interest: v }), [setState]);
  const setFees = useCallback((v: number) => setState({ fees: v }), [setState]);
  const setFrequency = useCallback((v: number) => setState({ frequency: v }), [setState]);
  const setPrepay = useCallback((v: number) => setState({ prepay: v }), [setState]);
  const setPrepayFreq = useCallback((v: number) => setState({ prepayFreq: v }), [setState]);

  const result = useMemo(() => {
    switch (group) {
      case 'core':
        return calculateCoreInterest({ mode: mode as any, principal, rate, time });
      case 'loan':
        return calculateLoanInterest({ mode: mode as any, principal, rate, time, prepaymentAmount: prepay, prepaymentFrequency: prepayFreq });
      case 'rate':
        return calculateRateUtility({ mode: mode as any, principal, rate, time, interest });
      case 'adv':
        return calculateAdvanced({ mode: mode as any, principal, rate, time, frequency, fees });
      default:
        return { success: false, error: { code: 'INVALID', message: 'Invalid group' } };
    }
  }, [group, mode, principal, rate, time, interest, fees, frequency, prepay, prepayFreq]);

  const summary = useMemo(() => {
    if (!result.success || !result.data) return "Calculation Error";
    const d = result.data;
    const lines = [`Interest Calculator: ${MODES[group].find(m => m.id === mode)?.label || mode}`];
    
    if (d.principal !== undefined) lines.push(`Principal: ${formatINR(d.principal)}`);
    if (d.rate !== undefined) lines.push(`Rate: ${d.rate}%`);
    if (d.time !== undefined) lines.push(`Time: ${d.time}`);
    
    if (d.finalAmount !== undefined) lines.push(`Final Amount: ${formatINR(d.finalAmount)}`);
    if (d.totalInterest !== undefined) lines.push(`Total Interest: ${formatINR(d.totalInterest)}`);
    if (d.emi !== undefined) lines.push(`EMI: ${formatINR(d.emi)}`);
    if (d.effectiveRate !== undefined) lines.push(`Effective Rate: ${formatPercent(d.effectiveRate)}`);
    
    return lines.join('\n');
  }, [result, group, mode]);

  const renderInputs = () => {
    const isRateUtil = group === 'rate';
    const isLoan = group === 'loan';
    const isAdv = group === 'adv';

    const timeLabel = mode === 'daily' ? 'Duration (Days)' : mode === 'monthly' ? 'Duration (Months)' : 'Duration (Years)';

    return (
      <div className="space-y-6">
        <SegmentedControl 
          options={MODES[group]} 
          activeId={mode} 
          onChange={(id) => setMode(id as CalculatorMode)} 
        />

        {mode !== 'find_principal' && mode !== 'rule_of_72' && mode !== 'ear' && mode !== 'apy' && (
          <SliderField label="Principal Amount" id="principal" min={1000} max={10000000} step={1000} value={principal} onChange={setPrincipal} format={FMT_INR} />
        )}

        {mode !== 'find_rate' && (
          <SliderField label="Annual Interest Rate" id="rate" min={0.1} max={50} step={0.1} value={rate} onChange={setRate} format={FMT_PERCENT} />
        )}

        {mode !== 'find_time' && mode !== 'rule_of_72' && mode !== 'ear' && mode !== 'apy' && (
          <SliderField label={timeLabel} id="time" min={1} max={ mode === 'daily' ? 3650 : mode === 'monthly' ? 360 : 50 } step={1} value={time} onChange={setTime} format={(v) => String(v)} />
        )}

        {isRateUtil && mode !== 'rule_of_72' && (
          <SliderField label="Total Interest" id="interest" min={100} max={10000000} step={100} value={interest} onChange={setInterest} format={FMT_INR} />
        )}

        {isLoan && mode === 'prepayment' && (
          <>
            <SliderField label="Prepayment Amount" id="prepay" min={0} max={principal} step={1000} value={prepay} onChange={setPrepay} format={FMT_INR} />
            <SliderField label="Prepayment Frequency (Months)" id="prepayFreq" min={1} max={12} step={1} value={prepayFreq} onChange={setPrepayFreq} format={(v) => String(v)} />
          </>
        )}

        {isAdv && mode === 'apr' && (
          <SliderField label="Total Fees" id="fees" min={0} max={100000} step={100} value={fees} onChange={setFees} format={FMT_INR} />
        )}

        {isAdv && (mode === 'ear' || mode === 'apy' || mode === 'fv') && (
          <SliderField label="Compounding Frequency (Per Year)" id="frequency" min={1} max={365} step={1} value={frequency} onChange={setFrequency} format={(v) => String(v)} />
        )}
      </div>
    );
  };

  const renderOutputs = () => {
    if (!result.success || !result.data) {
      return (
        <div role="alert" className="p-4 bg-error/10 text-error rounded-xl border border-error/20">
          Calculation Error: {result.error?.message}
        </div>
      );
    }

    const { data } = result;

    return (
      <div className="space-y-4" aria-live="polite" aria-atomic="false">
        {data.finalAmount !== undefined && (
          <MetricCard label="Final Amount" value={formatINR(data.finalAmount)} accent />
        )}
        {data.totalInterest !== undefined && (
          <MetricCard label="Total Interest" value={formatINR(data.totalInterest)} />
        )}
        {data.emi !== undefined && (
          <MetricCard label="EMI" value={formatINR(data.emi)} />
        )}
        {data.principal !== undefined && mode === 'find_principal' && (
          <MetricCard label="Principal Needed" value={formatINR(data.principal)} accent />
        )}
        {data.rate !== undefined && mode === 'find_rate' && (
          <MetricCard label="Interest Rate" value={formatPercent(data.rate)} accent />
        )}
        {data.time !== undefined && (mode === 'find_time' || mode === 'rule_of_72') && (
          <MetricCard label="Time Period" value={`${data.time.toFixed(2)} ${mode === 'find_time' ? 'Years' : 'Years to Double'}`} accent />
        )}
        {data.effectiveRate !== undefined && (
          <MetricCard label="Effective Rate" value={formatPercent(data.effectiveRate)} accent />
        )}
        
        {data.schedule && data.schedule.length > 0 && (
          <div className="pt-4 space-y-2">
            <h4 className="text-sm font-bold text-text-muted">Amortization Schedule</h4>
            <div className="max-h-64 overflow-y-auto border border-border rounded-xl">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-elevated sticky top-0">
                  <tr>
                    <th scope="col" className="p-2">#</th>
                    <th scope="col" className="p-2">Payment</th>
                    <th scope="col" className="p-2">Principal</th>
                    <th scope="col" className="p-2">Interest</th>
                    <th scope="col" className="p-2">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {data.schedule.slice(0, 120).map((row) => (
                    <tr key={row.period} className="border-t border-border hover:bg-elevated/50">
                      <td className="p-2">{row.period}</td>
                      <td className="p-2">{formatINR(row.payment)}</td>
                      <td className="p-2">{formatINR(row.principal)}</td>
                      <td className="p-2">{formatINR(row.interest)}</td>
                      <td className="p-2">{formatINR(row.balance)}</td>
                    </tr>
                  ))}
                  {data.schedule.length > 120 && (
                    <tr><td colSpan={5} className="p-2 text-center text-text-muted">Showing first 120 periods...</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <ToolWorkspace
      layout="split"
      tabs={{
        options: [...GROUPS],
        activeId: group,
        onChange: setGroup
      }}
      input={renderInputs()}
      output={renderOutputs()}
      infoPanel={
        <CalculatorActionBar
          summary={summary}
          toolId="interest-calculator"
          historyLabel={`${MODES[group].find(m => m.id === mode)?.label} Calc`}
          historyData={state}
        />
      }
    />
  );
}
