"use client";
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { useCurrencyStore } from "@/src/features/currency-converter/store";
import { clearExpiredCurrencyRates } from "@/src/lib/db";
import { 
  RefreshCw, 
  AlertTriangle, 
  Clock, 
  ArrowRightLeft,
  Globe,
  WifiOff,
  Terminal,
  ChevronUp,
  ExternalLink,
  Activity
} from "lucide-react";
import { cn } from "@/src/lib/utils";
import { CurrencySelect } from "@/src/features/currency-converter/components/CurrencySelect";

const cat = CATEGORIES.find((c) => c.id === "calculators")!;

const POPULAR_CURRENCIES = ["USD", "EUR", "INR", "GBP", "JPY", "AUD", "CAD", "CHF", "CNY", "SGD", "AED"];

const CURRENCY_LABELS: Record<string, string> = {
  USD: "US Dollar",
  EUR: "Euro",
  GBP: "British Pound",
  INR: "Indian Rupee",
  JPY: "Japanese Yen",
  AUD: "Australian Dollar",
  CAD: "Canadian Dollar",
  CHF: "Swiss Franc",
  SGD: "Singapore Dollar",
  AED: "UAE Dirham",
  CNY: "Chinese Yuan",
  NZD: "NZ Dollar",
  HKD: "HK Dollar",
  BRL: "Brazilian Real",
  ZAR: "SA Rand",
  RUB: "Russian Ruble",
  KRW: "South Korean Won",
  TRY: "Turkish Lira",
  MXN: "Mexican Peso",
  IDR: "Indonesian Rupiah",
  THB: "Thai Baht",
  MYR: "Malaysian Ringgit",
  PHP: "Philippine Peso",
  SAR: "Saudi Riyal",
  KWD: "Kuwaiti Dinar",
  QAR: "Qatari Riyal",
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$", EUR: "€", GBP: "£", INR: "₹", JPY: "¥",
  AUD: "A$", CAD: "C$", CHF: "Fr", SGD: "S$", AED: "د.إ", CNY: "¥",
  NZD: "$", HKD: "$", BRL: "R$", ZAR: "R", RUB: "₽", KRW: "₩",
  TRY: "₺", MXN: "$", IDR: "Rp", THB: "฿", MYR: "RM", PHP: "₱",
  SAR: "ر.س", KWD: "د.ك", QAR: "ر.ق",
};

export default function CurrencyConverterClient() {
  const ratesData = useCurrencyStore(state => state.ratesData);
  const isLoading = useCurrencyStore(state => state.isLoading);
  const error = useCurrencyStore(state => state.error);
  const amount = useCurrencyStore(state => state.amount);
  const from = useCurrencyStore(state => state.from);
  const to = useCurrencyStore(state => state.to);
  const fetchRates = useCurrencyStore(state => state.fetchRates);
  const setAmount = useCurrencyStore(state => state.setAmount);
  const setFrom = useCurrencyStore(state => state.setFrom);
  const setTo = useCurrencyStore(state => state.setTo);
  const swapCurrencies = useCurrencyStore(state => state.swapCurrencies);

  const [showDebug, setShowDebug] = useState(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isOffline, setIsOffline] = useState<boolean>(
    () => typeof navigator !== 'undefined' && !navigator.onLine
  );

  useEffect(() => {
    const updateOnlineStatus = () => setIsOffline(!navigator.onLine);
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => {
      setCurrentTime(Date.now());
    });
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchRates();
    clearExpiredCurrencyRates();
  }, [fetchRates]);

  const currencies = useMemo(() => {
    if (!ratesData) return Object.keys(CURRENCY_LABELS);
    const apiCurrencies = Object.keys(ratesData.rates);
    // Combine known labels with any extra from API
    return Array.from(new Set([...Object.keys(CURRENCY_LABELS), ...apiCurrencies])).sort();
  }, [ratesData]);

  const currencyOptions = useMemo(() => {
    return currencies.map(code => ({
      code,
      name: CURRENCY_LABELS[code] || "Currency"
    }));
  }, [currencies]);

  const convert = useCallback((val: number, f: string, t: string): number | null => {
    if (!ratesData) return null;
    const baseRate = ratesData.rates[f] ?? (f === ratesData.base ? 1 : undefined);
    const targetRate = ratesData.rates[t] ?? (t === ratesData.base ? 1 : undefined);
    if (!baseRate || !targetRate) return null;
    // Cross conversion through API base currency
    return (val / baseRate) * targetRate;
  }, [ratesData]);

  const result = useMemo(() => {
    const v = parseFloat(amount) || 0;
    return convert(v, from, to);
  }, [amount, from, to, convert]);

  const rate = useMemo(() => convert(1, from, to), [from, to, convert]);

  const fmt = (n: number, currency: string, highPrecisionSmall = false): string => {
    const sym = CURRENCY_SYMBOLS[currency] ?? currency;
    if (currency === "JPY") return sym + Math.round(n).toLocaleString();
    if (highPrecisionSmall && n > 0 && n < 1) {
      return sym + n.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
    }
    return sym + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const getTimeAgo = (timestamp: number) => {
    if (!currentTime) return "loading...";
    const seconds = Math.floor((currentTime - timestamp) / 1000);
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return new Date(timestamp).toLocaleDateString();
  };

  const isStale = ratesData && currentTime > 0 && (currentTime > ratesData.expiresAt);

  return (
    <div className="space-y-6">
      {/* Network/Status Banners */}
      {error && (
        <div className="bg-error/10 border border-error/30 rounded-xl p-4 text-xs font-bold text-error space-y-2" role="alert">
          <div className="flex items-center gap-3">
            <AlertTriangle size={16} aria-hidden="true" />
            {error}
          </div>
          {ratesData?.debugInfo && (
            <button 
              type="button"
              onClick={() => setShowDebug(true)}
              className="ml-7 min-h-11 text-xs uppercase tracking-widest text-error hover:underline flex items-center gap-1 outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg px-2 cursor-pointer"
            >
              <Terminal size={12} aria-hidden="true" />
              View Technical Details
            </button>
          )}
        </div>
      )}

      {isOffline && !ratesData && (
        <div className="bg-surface border border-border rounded-2xl p-12 text-center space-y-4">
          <div className="w-16 h-16 bg-blue/10 rounded-full flex items-center justify-center mx-auto text-blue">
            <WifiOff size={32} aria-hidden="true" />
          </div>
          <h3 className="text-lg font-black uppercase tracking-tight">Offline</h3>
          <p className="text-sm text-text-4 max-w-xs mx-auto font-bold uppercase leading-relaxed">
            Internet connection required to load exchange rates for the first time.
          </p>
          <button 
            type="button"
            onClick={() => fetchRates(true)}
            className="min-h-11 px-6 py-3 bg-blue text-white rounded-xl text-tiny font-bold uppercase tracking-widest-sm hover:scale-105 active:scale-95 transition-all outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      )}

      {ratesData && (isOffline || (ratesData.source === 'cache' && isStale)) && (
        <div className="bg-warning/10 border border-warning/30 rounded-xl p-4 text-xs font-bold text-warning flex items-center gap-3" role="alert">
          <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
          <div className="flex-1">
            {isOffline ? "You are currently offline." : "Using cached rates – go online for live updates."} 
            <span className="block mt-0.5 opacity-80 font-medium">Last updated: {new Date(ratesData.timestamp).toLocaleString()}</span>
          </div>
        </div>
      )}

      {/* Debug Console */}
      {showDebug && ratesData?.debugInfo && (
        <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-2xl">
          <div className="px-5 py-3 border-b border-border flex items-center justify-between bg-surface/50">
            <div className="flex items-center gap-2 text-text-4">
              <Terminal size={14} aria-hidden="true" />
              <span className="text-tiny font-bold uppercase tracking-widest-sm">Network Diagnostics</span>
            </div>
            <button 
              type="button"
              onClick={() => setShowDebug(false)}
              aria-label="Close network diagnostics"
              className="min-h-11 min-w-11 flex items-center justify-center text-text-4 hover:text-text transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg cursor-pointer"
            >
              <ChevronUp size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-surface/80 p-3 rounded-xl border border-border/50">
                <span className="block text-xs text-text-4 font-black uppercase tracking-widest mb-1">Total Latency</span>
                <span className="text-blue font-mono text-sm font-bold tabular-nums">{ratesData.debugInfo.latency || 'N/A'}ms</span>
              </div>
              <div className="bg-surface/80 p-3 rounded-xl border border-border/50">
                <span className="block text-xs text-text-4 font-black uppercase tracking-widest mb-1">Active Source</span>
                <span className="text-success font-mono text-sm font-bold uppercase">{ratesData.source}</span>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs text-text-4 font-black uppercase tracking-widest px-1">Fetch Attempts</span>
              {ratesData.debugInfo.attempts.map((attempt, i) => (
                <div key={i} className="bg-surface/80 p-3 rounded-xl border border-border/50 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={cn(
                        "w-1.5 h-1.5 rounded-full",
                        attempt.success ? "bg-success" : "bg-error"
                      )} />
                      <span className="text-xs font-bold text-text-3 uppercase">{attempt.source}</span>
                    </div>
                    {attempt.latency && <span className="text-xs font-mono text-text-4 tabular-nums">{attempt.latency}ms</span>}
                  </div>
                  {attempt.url && (
                    <div className="flex items-center gap-1.5 opacity-50 overflow-hidden">
                      <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
                      <span className="text-xs font-mono truncate text-text-4">{attempt.url}</span>
                    </div>
                  )}
                  {attempt.error && (
                    <div className="text-xs font-mono text-error/80 leading-relaxed bg-error/5 p-2 rounded-lg border border-error/10">
                      ERR: {attempt.error} {attempt.status && `(HTTP ${attempt.status})`}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ToolWorkspace
        layout="split"
        input={
          <div className="space-y-5 relative">
            {isLoading && (
              <div className="w-full h-1 bg-blue/20 overflow-hidden rounded-full mb-4">
                <div className="h-full bg-blue animate-progress w-full" />
              </div>
            )}

            <ToolInput
              label="Amount"
              type="number"
              value={amount}
              onChange={setAmount}
              placeholder="Enter amount"
            />

            <div className="grid grid-cols-1 sm:grid-cols-11 gap-4 items-end relative z-above">
              <div className="sm:col-span-5">
                <CurrencySelect
                  label="From"
                  value={from}
                  onChange={setFrom}
                  options={currencyOptions}
                  popularCodes={POPULAR_CURRENCIES}
                />
              </div>

              <div className="sm:col-span-1 flex justify-center pb-2">
                <button
                  type="button"
                  onClick={swapCurrencies}
                  aria-label="Swap currencies"
                  className="min-h-11 min-w-11 flex items-center justify-center p-3 rounded-full bg-surface border border-border hover:border-blue hover:text-blue transition-all active:rotate-180 duration-500 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  <ArrowRightLeft size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="sm:col-span-5">
                <CurrencySelect
                  label="To"
                  value={to}
                  onChange={setTo}
                  options={currencyOptions}
                  popularCodes={POPULAR_CURRENCIES}
                />
              </div>
            </div>

            {/* Freshness Indicator */}
            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2 text-tiny font-bold uppercase tracking-widest-sm text-text-4" aria-live="polite">
                {isLoading ? (
                  <>
                    <RefreshCw size={12} className="animate-spin text-blue" aria-hidden="true" />
                    <span className="text-blue">Updating rates...</span>
                  </>
                ) : ratesData ? (
                  <>
                    {isStale ? <AlertTriangle size={12} className="text-warning" aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
                    <span className={cn(isStale && "text-warning")}>
                      Rates updated: {getTimeAgo(ratesData.timestamp)}
                      {isStale && " (May be outdated)"}
                    </span>
                    <button 
                      type="button"
                      onClick={() => setShowDebug(!showDebug)}
                      aria-expanded={showDebug}
                      className={cn(
                        "ml-2 min-h-11 px-2 flex items-center gap-1 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg cursor-pointer",
                        showDebug ? "text-blue" : "hover:text-blue opacity-70 hover:opacity-100"
                      )}
                    >
                      <Activity size={12} aria-hidden="true" />
                      Diagnostics
                    </button>
                  </>
                ) : null}
              </div>
              
              <button
                type="button"
                onClick={() => fetchRates(true)}
                disabled={isLoading}
                aria-label="Refresh exchange rates"
                className="min-h-11 px-2 flex items-center gap-1.5 text-tiny font-bold uppercase tracking-widest-sm text-blue hover:opacity-70 disabled:opacity-30 transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg cursor-pointer"
              >
                <RefreshCw size={12} className={cn(isLoading && "animate-spin")} aria-hidden="true" />
                Refresh
              </button>
            </div>
          </div>
        }
        output={
          <div aria-live="polite">
            <ToolResultArea
              label={`Converted Amount (${to})`}
              value={
                ratesData
                  ? result !== null && rate !== null
                    ? `${fmt(result, to)}\n\nExchange Rate: 1 ${from} = ${fmt(rate, to, true)}`
                    : `Rate unavailable for ${from} → ${to} in current source`
                  : ''
              }
              contentClassName="text-3xl font-black tabular-nums tracking-tight"
            />
          </div>
        }
        infoPanel={
          <div className="bg-surface border border-border rounded-4xl overflow-hidden shadow-sm">
            <div className="p-5 border-b border-border bg-surface/50 backdrop-blur-sm flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Globe size={18} className="text-blue" aria-hidden="true" />
                <h2 className="font-black uppercase tracking-widest text-xs">Live Market Rates</h2>
              </div>
              <span className="text-xs font-bold text-text-4 uppercase tracking-wider">Base: {from}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-surface border-b border-border">
                    <th className="px-6 py-4 text-left font-black uppercase tracking-widest text-xs text-text-3">Currency</th>
                    <th className="px-6 py-4 text-left font-black uppercase tracking-widest text-xs text-text-3">Name</th>
                    <th className="px-6 py-4 text-right font-black uppercase tracking-widest text-xs text-text-3">Rate (1 {from})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/30">
                  {currencies.slice(0, 15).map((c) => {
                    const r = convert(1, from, c);
                    return (
                      <tr
                        key={c}
                        className={cn(
                          "transition-colors",
                          c === to ? "bg-blue/5" : "hover:bg-blue/5"
                        )}
                      >
                        <td className="px-6 py-4 font-mono font-black text-xs text-text">{c}</td>
                        <td className="px-6 py-4 text-xs font-bold text-text-3">{CURRENCY_LABELS[c] || c}</td>
                        <td className={cn(
                          "px-6 py-4 text-right font-black tabular-nums text-xs",
                          c === to ? "text-blue" : "text-text"
                        )}>
                          {r !== null ? fmt(r, c, true) : '--'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="p-4 bg-bg/30 text-center">
              <p className="text-xs font-bold text-text-4 uppercase tracking-widest">
                Showing top market currencies. All conversions use live mid-market rates.
              </p>
            </div>
          </div>
        }
      />
    </div>
  );
}
