import React, { useState } from 'react';
import { FireInputs } from '@/src/features/calculators/financial-freedom/models/assumptions';
import { workerOrchestrator } from '@/src/engine/workers/WorkerOrchestrator';
import { runHistoricalBacktest, HISTORICAL_CRISES, MonteCarloResults } from '@/src/features/calculators/financial-freedom/engine/monte-carlo-engine';
import { formatCurrency } from '@/src/lib/utils';
import { logger } from '@/src/lib/logger';
import { Activity, AlertTriangle, ShieldAlert, Zap, Loader2 } from 'lucide-react';

interface MonteCarloPanelProps {
  inputs: FireInputs;
  baselineTargetCorpus: number;
}

export function MonteCarloPanel({ inputs, baselineTargetCorpus }: MonteCarloPanelProps) {
  const [isSimulating, setIsSimulating] = useState(false);
  const [mcResults, setMcResults] = useState<MonteCarloResults | null>(null);
  const [mcError, setMcError] = useState<string | null>(null);
  const [trials, setTrials] = useState(1000);
  
  const [selectedCrisis, setSelectedCrisis] = useState<keyof typeof HISTORICAL_CRISES | 'none'>('none');
  
  // Compute crisis instantly on main thread since it's just 1 deterministic projection run
  const crisisResult = selectedCrisis !== 'none' ? runHistoricalBacktest(inputs, selectedCrisis) : null;
  const isCrisisFailing = crisisResult && crisisResult.depletionAge !== null;

  const handleRunMonteCarlo = async () => {
    setIsSimulating(true);
    setMcResults(null);
    setMcError(null);
    try {
      // Dispatch randomized return trials via Web Worker
      const result = await workerOrchestrator.dispatch<MonteCarloResults>(
        'calculateMonteCarloSimulation',
        [inputs, trials, 1.0],
        undefined,
        undefined,
        undefined,
        true,
        2,
        undefined,
        undefined,
        'normal'
      );
      setMcResults(result);
    } catch (e) {
      logger.error('Monte Carlo Simulation failed', {
        toolId: 'financial-freedom-calculator',
        error: e instanceof Error ? e.message : String(e),
      });
      setMcError('Monte Carlo simulation failed to complete. Please try again.');
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <section className="mt-8 space-y-6">
      <div className="flex items-center gap-3 border-b border-border/50 pb-4">
        <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center">
          <Activity className="w-5 h-5 text-primary" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-text-primary m-0">Risk & Monte Carlo Simulation</h2>
          <p className="text-sm text-text-muted mt-1">Stress test your FIRE portfolio against historical crashes and market volatility.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sequence of Returns Risk Panel */}
        <div className="bg-elevated border border-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-5 h-5 text-warning" aria-hidden="true" />
            <h3 className="font-semibold text-text-primary">Historical Sequence Risk</h3>
          </div>
          <p className="text-sm text-text-muted">
            What if a severe market crash happens the exact year you retire? 
            Select a historical crisis to see if your portfolio survives.
          </p>

          <div className="relative">
            <select
              aria-label="Select a Historical Crisis"
              value={selectedCrisis}
              onChange={(e) => setSelectedCrisis(e.target.value as keyof typeof HISTORICAL_CRISES | 'none')}
              className="w-full min-h-11 bg-surface/50 border border-border rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-border-focus appearance-none"
            >
              <option value="none">-- Select a Historical Crisis --</option>
              <option value="1929_Great_Depression">1929 Great Depression (-43% max drop)</option>
              <option value="1973_Oil_Shock">1973 Oil Shock & Stagflation</option>
              <option value="2000_Dot_Com">2000 Dot Com Bubble Crash</option>
              <option value="2008_GFC">2008 Global Financial Crisis</option>
              <option value="2020_COVID">2020 COVID-19 Flash Crash</option>
            </select>
          </div>

          {selectedCrisis !== 'none' && crisisResult && (
            <div aria-live="polite" className={`p-4 rounded-xl border ${isCrisisFailing ? 'bg-error/10 border-error/20' : 'bg-success/10 border-success/20'} transition-all`}>
              <div className="flex items-start gap-3">
                <ShieldAlert className={`w-5 h-5 mt-0.5 ${isCrisisFailing ? 'text-error' : 'text-success'}`} aria-hidden="true" />
                <div>
                  <h4 className={`font-semibold ${isCrisisFailing ? 'text-error' : 'text-success'}`}>
                    {isCrisisFailing ? 'Portfolio Depleted' : 'Portfolio Survived'}
                  </h4>
                  <p className="text-sm text-text-muted mt-1 tabular-nums">
                    {isCrisisFailing 
                      ? `If this crisis hit the year you retired, your money would run out at age ${crisisResult.depletionAge}.`
                      : `Your portfolio successfully survived this crisis sequence up to age ${inputs.longevityAge ?? 85}. Terminal corpus: ${formatCurrency(Math.round(crisisResult.projectedCorpus))}.`}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Monte Carlo Simulation Panel */}
        <div className="bg-elevated border border-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-primary" aria-hidden="true" />
              <h3 className="font-semibold text-text-primary">Stochastic Volatility</h3>
            </div>
            <select
              aria-label="Number of Monte Carlo simulation trials"
              value={trials}
              onChange={(e) => setTrials(parseInt(e.target.value, 10))}
              disabled={isSimulating}
              className="bg-surface border border-border rounded-lg px-2 py-1 min-h-11 text-xs text-text-muted focus:outline-none focus:ring-2 focus:ring-border-focus"
            >
              <option value="1000">1,000 Trials</option>
              <option value="5000">5,000 Trials</option>
              <option value="10000">10,000 Trials</option>
            </select>
          </div>
          
          <p className="text-sm text-text-muted">
            Run thousands of randomized return trajectories to calculate your exact probability of success and confident survival bands.
          </p>

          <button
            type="button"
            onClick={handleRunMonteCarlo}
            disabled={isSimulating}
            className="w-full min-h-11 relative group overflow-hidden bg-primary/10 hover:bg-primary/20 text-primary font-bold py-3 px-4 rounded-xl transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            {isSimulating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Simulating {trials.toLocaleString()} paths...</span>
              </>
            ) : (
              <>
                <Activity className="w-5 h-5" aria-hidden="true" />
                <span>Run Monte Carlo Simulation</span>
              </>
            )}
          </button>

          {mcError && (
            <div role="alert" className="p-3 rounded-xl bg-error/10 border border-error/20 text-xs text-error font-medium">
              {mcError}
            </div>
          )}

          {mcResults && !isSimulating && (
            <div className="mt-4 space-y-4 tabular-nums" aria-live="polite">
              <div className="flex items-end justify-between border-b border-border/50 pb-3">
                <div>
                  <p className="text-sm text-text-muted">Probability of Success</p>
                  <p className="text-xs text-text-muted mt-0.5">({mcResults.totalTrials.toLocaleString()} iterations vs {formatCurrency(Math.round(baselineTargetCorpus))} goal)</p>
                </div>
                <div className="text-right">
                  <p className={`text-3xl font-bold ${mcResults.successRate >= 95 ? 'text-success' : mcResults.successRate >= 80 ? 'text-warning' : 'text-error'}`}>
                    {mcResults.successRate.toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">Confidence Bands (Terminal Corpus)</p>
                
                <div className="flex justify-between items-center text-sm">
                  <span className="text-text-muted">95% Confident (Worst 5%)</span>
                  <span className={mcResults.percentiles.p5 <= 0 ? 'text-error font-medium' : 'text-text-primary'}>
                    {mcResults.percentiles.p5 <= 0 ? 'Depleted' : formatCurrency(Math.round(mcResults.percentiles.p5))}
                  </span>
                </div>
                
                <div className="flex justify-between items-center text-sm">
                  <span className="text-text-muted">90% Confident (Worst 10%)</span>
                  <span className={mcResults.percentiles.p10 <= 0 ? 'text-error font-medium' : 'text-text-primary'}>
                    {mcResults.percentiles.p10 <= 0 ? 'Depleted' : formatCurrency(Math.round(mcResults.percentiles.p10))}
                  </span>
                </div>

                <div className="flex justify-between items-center text-sm">
                  <span className="text-text-muted">50% Median (Average case)</span>
                  <span className="font-semibold text-primary">
                    {formatCurrency(Math.round(mcResults.percentiles.p50))}
                  </span>
                </div>
                
                <div className="flex justify-between items-center text-sm">
                  <span className="text-text-muted">Best 10% (Bull Market)</span>
                  <span className="text-success">
                    {formatCurrency(Math.round(mcResults.percentiles.p90))}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
