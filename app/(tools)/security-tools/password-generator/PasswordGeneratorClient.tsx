"use client";

import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { Checkbox } from "@/components/ui/Checkbox";
import { SliderField } from "@/components/ui/SliderField";
import { Shield, Key, History, Zap, ShieldCheck, Lock, AlertTriangle, Info, Clock, Fingerprint } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { logger } from "@/src/lib/logger";
import { m, AnimatePresence } from "framer-motion";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import {
  generatePassphrase,
  generateSecretPreset,
  PASSPHRASE_BITS_PER_WORD,
  SECRET_PRESETS,
  type SecretPresetId,
} from "@/src/lib/passphrase";

type GeneratorMode = "password" | "passphrase" | "secret";

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER = "abcdefghijklmnopqrstuvwxyz";
const NUMS  = "0123456789";
const SYMS  = "!@#$%^&*()-_=+[]{}|;:,.<>?";

interface StrengthInfo {
  label: string;
  color: string;
  score: number;
  entropy: number;
  crackTime: string;
}

function calculateEntropy(password: string): number {
  if (!password) return 0;
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^A-Za-z0-9]/.test(password)) pool += SYMS.length;

  return pool > 0 ? password.length * Math.log2(pool) : 0;
}

function formatCrackTime(entropy: number): string {
  if (entropy >= 1024) return "Centuries";
  // Assuming 100 billion guesses per second (standard high-end GPU cluster)
  const guessesPerSecond = 1e11;
  const totalGuesses = Math.pow(2, entropy);
  const seconds = totalGuesses / guessesPerSecond;

  if (seconds < 1) return "Instantly";
  if (seconds < 60) return "Few seconds";
  if (seconds < 3600) return "Few minutes";
  if (seconds < 86400) return "Few hours";
  if (seconds < 2592000) return `${Math.floor(seconds / 86400)} days`;
  if (seconds < 31536000) return `${Math.floor(seconds / 2592000)} months`;
  if (seconds < 31536000000) return `${Math.floor(seconds / 31536000)} years`;
  return "Centuries";
}

function getStrength(password: string, entropyOverride?: number | null): StrengthInfo {
  const entropy = typeof entropyOverride === "number" && entropyOverride > 0
    ? entropyOverride
    : calculateEntropy(password);
  const crackTime = formatCrackTime(entropy);
  
  let score = 0;
  if (entropy > 40) score++;
  if (entropy > 60) score++;
  if (entropy > 80) score++;
  if (entropy > 100) score++;
  if (entropy > 120) score++;

  if (score <= 1) return { label: "Very Weak", color: "text-error", score, entropy, crackTime };
  if (score === 2) return { label: "Weak", color: "text-error/80", score, entropy, crackTime };
  if (score === 3) return { label: "Fair", color: "text-warning", score, entropy, crackTime };
  if (score === 4) return { label: "Strong", color: "text-blue", score, entropy, crackTime };
  return { label: "Excellent", color: "text-success", score, entropy, crackTime };
}

function randomIndex(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  let val = 0;
  do {
    crypto.getRandomValues(buf);
    val = buf[0]!;
  } while (val >= limit);
  return val % max;
}

function generatePassword(length: number, useUpper: boolean, useLower: boolean, useNums: boolean, useSyms: boolean): string {
  let charset = "";
  if (useUpper) charset += UPPER;
  if (useLower) charset += LOWER;
  if (useNums) charset += NUMS;
  if (useSyms) charset += SYMS;
  if (!charset) charset = LOWER + NUMS;

  let result = "";
  for (let i = 0; i < length; i++) {
    result += charset[randomIndex(charset.length)];
  }
  return result;
}

export default function PasswordGeneratorClient() {
  const [mode, setMode] = useState<GeneratorMode>("password");
  const [length, setLength] = useState(16);
  const [useUpper, setUseUpper] = useState(true);
  const [useLower, setUseLower] = useState(true);
  const [useNums, setUseNums] = useState(true);
  const [useSyms, setUseSyms] = useState(true);
  const [wordCount, setWordCount] = useState(8);
  const [separator, setSeparator] = useState("-");
  const [capitalizeWords, setCapitalizeWords] = useState(false);
  const [secretPreset, setSecretPreset] = useState<SecretPresetId>("api-hex-32");
  const [passwords, setPasswords] = useState<string[]>([]);
  const [entropyByResult, setEntropyByResult] = useState<Record<string, number>>({});
  const [analyzedPassword, setAnalyzedPassword] = useState<string>("");
  const [history, setHistory] = useState<string[]>([]);
  const [breachInfo, setBreachInfo] = useState<{ count: number | null; loading: boolean }>({ count: null, loading: false });

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const checkBreach = async (password: string) => {
    if (!password) return;
    setAnalyzedPassword(password);
    abortControllerRef.current?.abort();
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    setBreachInfo({ count: null, loading: true });
    try {
      const msgUint8 = new TextEncoder().encode(password);
      const hashBuffer = await crypto.subtle.digest("SHA-1", msgUint8);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
      
      const prefix = hashHex.substring(0, 5);
      const suffix = hashHex.substring(5);
      
      const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, { signal: abortController.signal });
      if (!res.ok) {
        throw new Error(`HIBP request failed with status ${res.status}`);
      }
      const text = await res.text();
      const lines = text.split("\n");
      const match = lines.find(line => line.split(":")[0] === suffix);
      
      if (match) {
        setBreachInfo({ count: parseInt(match.split(":")[1] || "0", 10), loading: false });
      } else {
        setBreachInfo({ count: 0, loading: false });
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      logger.error("HIBP Check failed", { toolId: "password-generator", error: err });
      setBreachInfo({ count: null, loading: false });
    }
  };

  const generate = useCallback(() => {
    const nextEntropies: Record<string, number> = {};
    let newPasswords: string[];
    if (mode === "passphrase") {
      newPasswords = Array.from({ length: 5 }, () => {
        const res = generatePassphrase({ wordCount, separator, capitalize: capitalizeWords });
        nextEntropies[res.value] = res.entropyBits;
        return res.value;
      });
    } else if (mode === "secret") {
      newPasswords = Array.from({ length: 3 }, () => {
        const res = generateSecretPreset(secretPreset);
        nextEntropies[res.value] = res.entropyBits;
        return res.value;
      });
    } else {
      newPasswords = Array.from({ length: 5 }, () =>
        generatePassword(length, useUpper, useLower, useNums, useSyms)
      );
    }
    setEntropyByResult(nextEntropies);
    setPasswords(newPasswords);
    setAnalyzedPassword(newPasswords[0]!);
    setHistory(prev => [newPasswords[0]!, ...prev].slice(0, 10));
    if (mode === "password") {
      checkBreach(newPasswords[0]!);
    } else {
      setBreachInfo({ count: null, loading: false });
    }
  }, [mode, length, useUpper, useLower, useNums, useSyms, wordCount, separator, capitalizeWords, secretPreset]);

  const activePassword = analyzedPassword || passwords[0] || "";
  const activeEntropyOverride = entropyByResult[activePassword] ?? null;
  const strength = useMemo(
    () => activePassword ? getStrength(activePassword, activeEntropyOverride) : null,
    [activePassword, activeEntropyOverride]
  );

  return (
    <ToolWorkspace
      layout="split"
      input={
        <div className="space-y-6">
          <h2 className="text-sm font-black uppercase tracking-widest text-blue flex items-center gap-3">
            <Lock className="w-4 h-4" aria-hidden="true" />
            Generator Parameters
          </h2>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-elevated border border-border" role="group" aria-label="Generator mode">
            {([
              { id: "password", label: "Password" },
              { id: "passphrase", label: "Passphrase" },
              { id: "secret", label: "Secrets" },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={mode === item.id}
                onClick={() => setMode(item.id)}
                className={cn(
                  "min-h-11 px-2 rounded-lg text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                  mode === item.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-text-2 hover:text-text hover:bg-surface"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="space-y-8">
            {mode === "password" && (
              <>
                <SliderField
                  id="length"
                  label="Password Length"
                  min={8}
                  max={128}
                  value={length}
                  onChange={setLength}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Checkbox checked={useUpper} onChange={() => { if ([useUpper, useLower, useNums, useSyms].filter(Boolean).length > 1 || !useUpper) setUseUpper(v => !v) }} label="Uppercase (A-Z)" />
                  <Checkbox checked={useLower} onChange={() => { if ([useUpper, useLower, useNums, useSyms].filter(Boolean).length > 1 || !useLower) setUseLower(v => !v) }} label="Lowercase (a-z)" />
                  <Checkbox checked={useNums} onChange={() => { if ([useUpper, useLower, useNums, useSyms].filter(Boolean).length > 1 || !useNums) setUseNums(v => !v) }} label="Numbers (0-9)" />
                  <Checkbox checked={useSyms} onChange={() => { if ([useUpper, useLower, useNums, useSyms].filter(Boolean).length > 1 || !useSyms) setUseSyms(v => !v) }} label="Special Characters" />
                </div>
              </>
            )}

            {mode === "passphrase" && (
              <div className="space-y-5">
                <SliderField
                  id="word-count"
                  label="Word Count"
                  min={4}
                  max={16}
                  value={wordCount}
                  onChange={setWordCount}
                />
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">Separator</span>
                  <div className="grid grid-cols-4 gap-2" role="group" aria-label="Word separator">
                    {[
                      { val: "-", label: "Dash" },
                      { val: " ", label: "Space" },
                      { val: ".", label: "Dot" },
                      { val: "_", label: "Underscore" },
                    ].map((sep) => (
                      <button
                        key={sep.val}
                        type="button"
                        aria-pressed={separator === sep.val}
                        onClick={() => setSeparator(sep.val)}
                        className={cn(
                          "min-h-11 rounded-lg border text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                          separator === sep.val
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-surface text-text-2 hover:text-text"
                        )}
                      >
                        {sep.label}
                      </button>
                    ))}
                  </div>
                </div>
                <Checkbox
                  checked={capitalizeWords}
                  onChange={() => setCapitalizeWords((v) => !v)}
                  label="Capitalize each word"
                />
                <p className="text-xs text-text-3 leading-relaxed rounded-xl border border-border bg-elevated p-3">
                  Compact 256-word local Diceware-style list ({PASSPHRASE_BITS_PER_WORD} bits/word exact). {wordCount} words = <strong>{wordCount * PASSPHRASE_BITS_PER_WORD} bits</strong> of entropy.
                </p>
              </div>
            )}

            {mode === "secret" && (
              <div className="space-y-3" role="radiogroup" aria-label="Secret preset">
                {SECRET_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={secretPreset === preset.id}
                    onClick={() => setSecretPreset(preset.id)}
                    className={cn(
                      "w-full min-h-11 text-left p-3.5 rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                      secretPreset === preset.id
                        ? "border-primary bg-primary/10"
                        : "border-border bg-surface hover:border-border-focus"
                    )}
                  >
                    <span className="block text-xs font-black text-text">{preset.label}</span>
                    <span className="block text-xs text-text-3 mt-0.5">{preset.description}</span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={generate}
              disabled={mode === "password" && [useUpper, useLower, useNums, useSyms].filter(Boolean).length === 0}
              className={cn(
                "w-full min-h-11 py-4 text-primary-foreground text-sm font-black uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-2 group outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                mode === "password" && [useUpper, useLower, useNums, useSyms].filter(Boolean).length === 0 
                  ? "bg-elevated text-text-muted cursor-not-allowed" 
                  : "bg-primary hover:shadow-lg hover:shadow-primary/20 active:scale-98"
              )}
            >
              <Zap className="w-4 h-4 group-hover:scale-110 transition-transform" aria-hidden="true" />
              {mode === "passphrase" ? "Generate Passphrases" : mode === "secret" ? "Generate Secret Keys" : "Generate Secure Passwords"}
            </button>
          </div>
        </div>
      }
      output={
        <div aria-live="polite" className="h-full">
        <AnimatePresence mode="wait">
          {passwords.length > 0 ? (
            <m.div 
              key="results"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              {/* Strength Dashboard */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <div className="bg-surface border border-border p-5 rounded-3xl space-y-3">
                  <div className="flex items-center gap-2 text-text-muted">
                    <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="text-tiny font-bold uppercase tracking-wider">Entropy</span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-black text-text tabular-nums">{Math.floor(strength?.entropy || 0)}</span>
                    <span className="text-xs text-text-muted font-bold uppercase">bits</span>
                  </div>
                  <p className="text-xs text-text-3 font-medium">Measure of password randomness.</p>
                </div>

                <div className="bg-surface border border-border p-5 rounded-3xl space-y-3">
                  <div className="flex items-center gap-2 text-text-muted">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="text-tiny font-bold uppercase tracking-wider">Crack Time</span>
                  </div>
                  <span className={cn("text-xl font-black block", strength?.color)}>{strength?.crackTime}</span>
                  <p className="text-xs text-text-3 font-medium">Estimate using GPU clusters.</p>
                </div>

                <div className={cn(
                  "p-5 rounded-3xl space-y-3 border transition-colors sm:col-span-2 xl:col-span-1",
                  breachInfo.loading ? "bg-surface border-border" :
                  breachInfo.count === 0 ? "bg-success/5 border-success/20" :
                  breachInfo.count && breachInfo.count > 0 ? "bg-error/5 border-error/20" : "bg-surface border-border"
                )}>
                  <div className="flex items-center gap-2 text-text-muted">
                    <AlertTriangle className={cn("w-3.5 h-3.5", breachInfo.count ? "text-error" : "text-success")} aria-hidden="true" />
                    <span className="text-tiny font-bold uppercase tracking-wider">Breach Check</span>
                  </div>
                  {breachInfo.loading ? (
                    <div className="h-6 w-24 bg-elevated animate-pulse rounded-lg" />
                  ) : (
                    <span className={cn("text-xl font-black block tabular-nums", breachInfo.count ? "text-error" : "text-success")}>
                      {breachInfo.count === 0 ? "Clear" : breachInfo.count ? `${breachInfo.count.toLocaleString()} times` : "Unknown"}
                    </span>
                  )}
                  <p className="text-xs text-text-3 font-medium">Checked via HIBP API.</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between px-2">
                  <h2 className="text-sm font-black uppercase tracking-widest text-blue flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    Results
                  </h2>
                </div>

                <div className="space-y-3">
                  {passwords.map((pw, i) => (
                    <m.div 
                      key={i}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className={cn(
                        "bg-surface border border-border p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-4 transition-all hover:border-blue/30 shadow-sm group",
                        pw === activePassword && "ring-2 ring-blue/10 border-blue/20"
                      )}
                    >
                      <span className="font-mono text-sm sm:text-base text-text break-all flex-1 selection:bg-blue/20">{pw}</span>
                      <div className="flex items-center gap-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                         <button 
                          type="button"
                          onClick={() => {
                            checkBreach(pw);
                          }}
                          className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-text-muted hover:text-blue transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                          title="Analyze this password"
                          aria-label="Analyze this password"
                         >
                           <Info className="w-4 h-4" aria-hidden="true" />
                         </button>
                         <CopyButton text={pw} />
                      </div>
                    </m.div>
                  ))}
                </div>
              </div>
            </m.div>
          ) : (
            <m.div 
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="h-full flex flex-col items-center justify-center text-text-muted space-y-4 p-8 min-h-[400px]"
            >
              <Key className="w-12 h-12 opacity-20" aria-hidden="true" />
              <p className="text-sm font-medium">Generated passwords will appear here</p>
            </m.div>
          )}
        </AnimatePresence>
        </div>
      }
      infoPanel={
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <h2 className="text-tiny font-bold uppercase tracking-wider text-text-muted px-2">Security Audit</h2>
            <div className="bg-surface border border-border rounded-4xl p-4 sm:p-6 shadow-sm h-full">
               <div className="p-4 bg-success/5 border border-success/10 rounded-2xl space-y-3">
                <div className="flex items-center gap-2 text-success">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="text-tiny font-black uppercase tracking-widest">Privacy Guard</span>
                </div>
                <p className="text-xs text-text-3 leading-relaxed font-medium">
                  Breach checks use the <strong className="text-success">k-Anonymity</strong> model. We only send the first 5 characters of your password's hash. Your actual password never leaves your browser.
                </p>
              </div>
            </div>
          </div>

          {history.length > 0 && (
            <div className="space-y-6">
              <h2 className="text-tiny font-bold uppercase tracking-wider text-text-muted px-2 flex items-center gap-2">
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                Recent History
              </h2>
              <div className="bg-surface border border-border rounded-4xl p-4 sm:p-6 shadow-sm">
                <div className="space-y-2 max-h-72 overflow-y-auto pr-2 custom-scrollbar">
                  {history.map((pw, i) => (
                    <div key={i} className="flex items-center justify-between gap-3 p-2 rounded-lg hover:bg-bg transition-colors group">
                      <span className="font-mono text-xs text-text-muted break-all flex-1 truncate">{pw}</span>
                      <div className="flex items-center gap-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                         <button 
                          type="button"
                          onClick={() => checkBreach(pw)}
                          className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-text-muted hover:text-blue transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                          title="Check for breaches"
                          aria-label="Check password for breaches"
                         >
                           <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                         </button>
                         <CopyButton text={pw} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
