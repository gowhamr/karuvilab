'use client';

import React, { useState, useMemo } from 'react';
import { Shield, AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { useToast } from '@/components/ui/Toast';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';
import { ToolResultArea } from '@/components/ui/ToolResultArea';

type CSPDirective = 
  | 'default-src' 
  | 'script-src' 
  | 'style-src' 
  | 'img-src' 
  | 'font-src' 
  | 'connect-src'
  | 'frame-src'
  | 'media-src'
  | 'object-src'
  | 'worker-src'
  | 'manifest-src';

const COMMON_SOURCES = ["'self'", "'none'", "'unsafe-inline'", "'unsafe-eval'", "https:", "data:", "blob:"];

interface CSPConfig {
  directives: Record<string, string[]>;
  reportOnly: boolean;
}

const DEFAULT_CONFIG: CSPConfig = {
  directives: {
    'default-src': ["'self'"],
    'script-src': ["'self'"],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", "data:", "https:"],
    'font-src': ["'self'"],
    'connect-src': ["'self'"],
    'frame-src': ["'self'"],
    'object-src': ["'none'"],
  },
  reportOnly: false
};

const PRESETS = {
  Strict: {
    'default-src': ["'none'"],
    'script-src': ["'self'"],
    'style-src': ["'self'"],
    'img-src': ["'self'"],
    'font-src': ["'self'"],
    'connect-src': ["'self'"],
    'frame-src': ["'none'"],
    'object-src': ["'none'"],
    'worker-src': ["'self'"],
    'base-uri': ["'none'"],
    'form-action': ["'self'"]
  },
  Standard: {
    'default-src': ["'self'"],
    'script-src': ["'self'", "https:"],
    'style-src': ["'self'", "'unsafe-inline'", "https:"],
    'img-src': ["'self'", "data:", "https:"],
    'font-src': ["'self'", "data:", "https:"],
    'connect-src': ["'self'", "https:"],
    'frame-src': ["'self'"],
    'object-src': ["'none'"]
  },
  'Local Dev': {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", "data:", "blob:"],
    'connect-src': ["*"],
    'object-src': ["'none'"]
  }
};

function buildCSPString(config: CSPConfig): string {
  const parts = [];
  // Sort directives to keep output consistent
  const sortedKeys = Object.keys(config.directives).sort();
  for (const directive of sortedKeys) {
    const sources = config.directives[directive];
    if (sources && sources.length > 0) {
      parts.push(`${directive} ${sources.join(' ')}`);
    }
  }
  return parts.join('; ');
}

export default function CspBuilderClient() {
  const { toast } = useToast();
  const [config, setConfig] = useState<CSPConfig>(DEFAULT_CONFIG);
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<'header' | 'meta' | 'nginx' | 'apache'>('header');

  const cspString = useMemo(() => buildCSPString(config), [config]);

  const [importValue, setImportValue] = useState('');
  const [importError, setImportError] = useState('');

  const handleImport = () => {
    try {
      const trimmedInput = importValue.trim();
      if (!trimmedInput) return;

      let policy = trimmedInput;
      let isReportOnly = trimmedInput.toLowerCase().includes('report-only');

      const metaMatch = trimmedInput.match(/<meta\b[^>]*\bcontent\s*=\s*(["'])(.*?)\1/i);
      if (metaMatch?.[2]) {
        policy = metaMatch[2].trim();
      } else {
        policy = policy.replace(/^Content-Security-Policy(?:-Report-Only)?\s*:\s*/i, '').trim();
      }

      if (!policy) {
        setImportError('Invalid CSP format. Please check your string.');
        return;
      }

      const newDirectives: Record<string, string[]> = {};
      const parts = policy.split(';');
      
      parts.forEach(part => {
        const trimmed = part.trim();
        if (!trimmed) return;
        const [directive, ...sources] = trimmed.split(/\s+/);
        if (directive) {
          newDirectives[directive] = sources.filter(Boolean);
        }
      });

      if (Object.keys(newDirectives).length === 0) throw new Error('No valid directives found');
      
      setConfig({ directives: newDirectives, reportOnly: isReportOnly });
      setImportValue('');
      setImportError('');
      setActiveTab('header');
    } catch {
      setImportError('Invalid CSP format. Please check your string.');
    }
  };

  const toggleSource = (dir: string, src: string) => {
    const current = config.directives[dir] || [];
    let next;
    if (src === "'none'") {
      next = ["'none'"];
    } else {
      next = current.filter(s => s !== "'none'");
      if (next.includes(src)) {
        next = next.filter(s => s !== src);
      } else {
        next = [...next, src];
      }
    }
    setConfig({ ...config, directives: { ...config.directives, [dir]: next } });
  };

  const addCustomSource = (dir: string) => {
    const val = customInputs[dir]?.trim();
    if (!val) return;
    const current = (config.directives[dir] || []).filter(s => s !== "'none'");
    if (!current.includes(val)) {
      setConfig({ ...config, directives: { ...config.directives, [dir]: [...current, val] } });
    }
    setCustomInputs({ ...customInputs, [dir]: '' });
  };

  const removeSource = (dir: string, src: string) => {
    setConfig({
      ...config,
      directives: {
        ...config.directives,
        [dir]: config.directives[dir]!.filter(s => s !== src)
      }
    });
  };

  const addDirective = (dir: string) => {
    if (config.directives[dir]) return;
    setConfig({
      ...config,
      directives: { ...config.directives, [dir]: ["'self'"] }
    });
  };

  const removeDirective = (dir: string) => {
    const next = { ...config.directives };
    delete next[dir];
    setConfig({ ...config, directives: next });
  };

  // Warnings analysis
  const securityScore = useMemo(() => {
    let score = 100;
    const w = [];
    
    if (!config.directives['default-src']?.length) {
      w.push({ level: 'error', msg: 'Missing default-src. This is a massive fallback hole.' });
      score -= 30;
    }
    
    if (config.directives['script-src']?.includes("'unsafe-inline'")) {
      w.push({ level: 'error', msg: 'script-src allows unsafe-inline (XSS vulnerability).' });
      score -= 25;
    }
    
    if (config.directives['script-src']?.includes("'unsafe-eval'")) {
      w.push({ level: 'warn', msg: 'script-src allows unsafe-eval. Dangerous but sometimes needed.' });
      score -= 15;
    }

    if (config.directives['style-src']?.includes("'unsafe-inline'")) {
      w.push({ level: 'info', msg: 'style-src allows unsafe-inline. Common but technically a risk.' });
      score -= 5;
    }

    if (Object.values(config.directives).some(arr => arr.includes('*'))) {
      w.push({ level: 'error', msg: 'Wildcard (*) detected. Too permissive for production.' });
      score -= 20;
    }

    if (config.directives['object-src'] && !config.directives['object-src'].includes("'none'")) {
      w.push({ level: 'warn', msg: 'object-src should ideally be "none" to block plugins.' });
      score -= 10;
    }

    return { score: Math.max(0, score), warnings: w };
  }, [config]);

  const availableDirectives = [
    'default-src', 'script-src', 'style-src', 'img-src', 'font-src', 
    'connect-src', 'frame-src', 'media-src', 'object-src', 'worker-src', 
    'manifest-src', 'base-uri', 'form-action', 'frame-ancestors'
  ];

  const exportValue = activeTab === 'header' ? `${config.reportOnly ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy'}: ${cspString}` :
    activeTab === 'meta' ? `<meta http-equiv="${config.reportOnly ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy'}" content="${cspString.replace(/"/g, '&quot;')}">` :
    activeTab === 'nginx' ? `add_header ${config.reportOnly ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy'} "${cspString}";` :
    `Header set ${config.reportOnly ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy'} "${cspString}"`;

  return (
    <ToolWorkspace
      input={
        <div className="space-y-6">
          <div className="flex bg-bg border border-border p-1.5 rounded-2xl overflow-x-auto no-scrollbar gap-1 shadow-sm">
            {Object.entries(PRESETS).map(([name, directives]) => (
              <button 
                key={name}
                type="button"
                onClick={() => setConfig({ directives: JSON.parse(JSON.stringify(directives)), reportOnly: false })} 
                className="min-h-11 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest-sm hover:bg-surface transition-all whitespace-nowrap focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
              >
                {name}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            <label htmlFor="csp-import-input" className="text-xs font-bold uppercase tracking-widest-sm-lg text-text-muted flex items-center gap-2">
               Import & Analyze Existing Policy
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input 
                id="csp-import-input"
                type="text"
                value={importValue}
                onChange={(e) => {
                  if (e.target.value.length > 5 * 1024 * 1024) {
                    toast("CSP string exceeds 5MB limit", "error");
                  } else {
                    setImportValue(e.target.value);
                  }
                }}
                placeholder="Paste your CSP header or meta tag here..."
                className="flex-1 min-h-11 bg-bg border border-border rounded-xl px-4 py-3 text-xs font-mono text-text focus:border-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none shadow-inner"
              />
              <button 
                type="button"
                onClick={handleImport}
                className="min-h-11 px-8 py-3 bg-blue text-white rounded-xl text-xs font-bold uppercase tracking-widest-sm shadow-md hover:shadow-lg active:scale-95 transition-all focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
              >
                Analyze
              </button>
            </div>
            {importError && <p role="alert" className="text-xs text-error font-bold px-1">{importError}</p>}
          </div>
        </div>
      }
      optionsPanel={
        <div className="space-y-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-bold uppercase tracking-widest-sm-lg text-blue flex items-center gap-2">
              <Shield className="w-3.5 h-3.5" aria-hidden="true" /> Directives Configuration
            </h3>
            <div className="flex items-center gap-3">
              <label className="min-h-11 flex items-center gap-2 cursor-pointer bg-bg border border-border px-3 py-1.5 rounded-lg shadow-sm hover:border-blue/30 transition-colors">
                <input type="checkbox" checked={config.reportOnly} onChange={e => setConfig({...config, reportOnly: e.target.checked})} className="w-4 h-4 rounded text-warning focus-visible:ring-2 focus-visible:ring-border-focus" />
                <span className="text-xs font-black uppercase tracking-wider text-text-3">Report-Only</span>
              </label>
            </div>
          </div>

          <div className="space-y-4">
            {Object.keys(config.directives).map(dir => {
              const activeSources = config.directives[dir] || [];
              return (
                <div 
                  key={dir} 
                  className="bg-bg border border-border rounded-3xl p-5 space-y-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-text uppercase tracking-widest">{dir}</h4>
                    <button 
                      type="button"
                      onClick={() => removeDirective(dir)}
                      className="min-w-11 min-h-11 flex items-center justify-center text-text-muted hover:text-error transition-colors rounded-lg focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                      title={`Remove ${dir} directive`}
                      aria-label={`Remove ${dir} directive`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  
                  {/* Selected Sources Badges */}
                  <div className="flex flex-wrap gap-1.5 min-h-7">
                    {activeSources.map(src => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => removeSource(dir, src)}
                        aria-label={`Remove ${src} from ${dir}`}
                        className="min-h-11 flex items-center gap-1.5 px-3 py-1.5 bg-blue/5 border border-blue/10 text-blue rounded-lg text-xs font-mono font-bold hover:bg-error/10 hover:text-error hover:border-error/20 transition-colors focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                      >
                        <span>{src}</span>
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    ))}
                    {activeSources.length === 0 && <span className="text-xs text-text-muted italic py-1">No sources (fallback applies)</span>}
                  </div>

                  {/* Common Source Toggles */}
                  <div className="flex flex-wrap gap-1.5 pt-3 border-t border-border/50">
                    {COMMON_SOURCES.map(src => (
                      <button
                        key={src}
                        type="button"
                        aria-pressed={activeSources.includes(src)}
                        onClick={() => toggleSource(dir, src)}
                        className={cn(
                          "min-h-11 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all border focus-visible:ring-2 focus-visible:ring-border-focus outline-none",
                          activeSources.includes(src) ? "bg-blue text-white border-blue shadow-md shadow-blue/20" : "bg-transparent text-text-muted border-transparent hover:bg-surface/50"
                        )}
                      >
                        {src}
                      </button>
                    ))}
                  </div>

                  {/* Custom Input */}
                  <div className="flex items-center gap-2">
                    <input 
                      type="text" 
                      value={customInputs[dir] || ''} 
                      onChange={e => setCustomInputs({...customInputs, [dir]: e.target.value})}
                      onKeyDown={e => e.key === 'Enter' && addCustomSource(dir)}
                      aria-label={`Custom source for ${dir}`}
                      placeholder="e.g. *.google.com"
                      className="flex-1 min-h-11 bg-surface border border-border rounded-xl px-3 py-2 text-xs font-mono text-text focus:border-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => addCustomSource(dir)}
                      className="min-h-11 px-4 py-2 bg-blue text-white rounded-xl text-xs font-bold uppercase tracking-widest shrink-0 shadow-sm active:scale-95 transition-all focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                    >
                      Add
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add New Directive Dropdown */}
          <div className="pt-4 border-t border-border/50">
             <div className="flex items-center gap-3">
               <select 
                 aria-label="Add CSP directive"
                 onChange={(e) => { if(e.target.value) addDirective(e.target.value); e.target.value = ''; }}
                 className="flex-1 min-h-11 bg-bg border border-border rounded-xl px-4 py-3 text-xs font-bold text-text-2 focus:border-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                 value=""
               >
                 <option value="" disabled>Add more directives...</option>
                 {availableDirectives.filter(d => !config.directives[d]).map(d => (
                   <option key={d} value={d}>{d}</option>
                 ))}
               </select>
             </div>
          </div>
        </div>
      }
      output={
        <div className="space-y-8 flex flex-col h-full">
          <div className="flex flex-col space-y-4 flex-1">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex bg-bg border border-border p-1 rounded-xl shadow-inner overflow-x-auto w-full sm:w-auto">
                {(['header', 'meta', 'nginx', 'apache'] as const).map(t => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={activeTab === t}
                    onClick={() => setActiveTab(t)}
                    className={cn("flex-1 min-h-11 px-4 py-2 rounded-lg text-xs font-black uppercase tracking-widest transition-all focus-visible:ring-2 focus-visible:ring-border-focus outline-none", activeTab === t ? "bg-surface text-text shadow-sm" : "text-text-muted hover:text-text")}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div aria-live="polite" className={cn(
                "px-3 py-1 rounded-full text-xs font-black uppercase tabular-nums",
                securityScore.score > 80 ? "bg-success/10 text-success" :
                securityScore.score > 50 ? "bg-warning/10 text-warning" : "bg-error/10 text-error"
              )}>
                Score: {securityScore.score}
              </div>
            </div>
            
            <ToolResultArea
              label="Generated Policy"
              value={exportValue}
              className="flex-1"
              contentClassName="min-h-[200px]"
            />
          </div>

          <div className="space-y-4 pt-6 border-t border-border">
            <h3 className="text-xs font-bold uppercase tracking-widest-sm-lg text-text-muted flex items-center gap-2">
               Security Analysis
            </h3>
            {securityScore.warnings.length === 0 ? (
              <div aria-live="polite" className="p-5 bg-success/10 border border-success/30 rounded-3xl flex items-center gap-4">
                 <div className="w-10 h-10 rounded-full bg-success/20 flex items-center justify-center text-success shrink-0">
                   <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                 </div>
                 <div>
                   <p className="text-sm font-black text-success uppercase tracking-wide">Secure Policy</p>
                   <p className="text-xs font-bold text-text-2 mt-0.5 leading-tight">Your CSP follows modern security best practices.</p>
                 </div>
              </div>
            ) : (
              <div className="space-y-3" aria-live="polite">
                <div className="p-5 bg-warning/10 border border-warning/30 rounded-3xl flex items-center gap-4 mb-2">
                   <div className="w-10 h-10 rounded-full bg-warning/20 flex items-center justify-center text-warning shrink-0">
                     <AlertTriangle className="w-6 h-6" aria-hidden="true" />
                   </div>
                   <div>
                     <p className="text-sm font-black text-warning uppercase tracking-wide">Optimization Needed</p>
                     <p className="text-xs font-bold text-text-2 mt-0.5 leading-tight tabular-nums">
                       {securityScore.warnings.length} {securityScore.warnings.length === 1 ? 'issue' : 'issues'} identified for review.
                     </p>
                   </div>
                </div>
                <div className="space-y-2">
                  {securityScore.warnings.map((w, i) => (
                    <div key={i} className="flex gap-3 text-xs text-text-3 font-bold bg-bg p-3.5 rounded-2xl border border-border leading-relaxed">
                      <span className={cn(
                        "font-black shrink-0",
                        w.level === 'error' ? 'text-error' : w.level === 'warn' ? 'text-warning' : 'text-blue'
                      )}>
                        {w.level.toUpperCase()}
                      </span> 
                      {w.msg}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      }
    />
  );
}

