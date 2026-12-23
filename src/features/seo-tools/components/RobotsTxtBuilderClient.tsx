"use client";
import { useState, useMemo } from "react";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { CopyButton } from "@/components/ui/CopyButton";
import { useObjectUrlManager } from "@/src/lib/hooks";



interface RuleSet {
  id: number;
  userAgent: string;
  allow: string;
  disallow: string;
  crawlDelay: string;
}

let nextId = 1;

export default function RobotsTxtBuilderClient() {
  const { createUrl } = useObjectUrlManager();
  const [rules, setRules] = useState<RuleSet[]>([
    { id: nextId++, userAgent: "*", allow: "/", disallow: "/admin, /private", crawlDelay: "" },
  ]);
  const [sitemapUrl, setSitemapUrl] = useState("https://example.com/sitemap.xml");

  const inputClass = "w-full px-4 py-3 bg-bg border border-border rounded-xl focus:ring-2 focus:ring-primary outline-none transition-all text-sm";

  const addRule = () => {
    setRules(r => [...r, { id: nextId++, userAgent: "*", allow: "", disallow: "", crawlDelay: "" }]);
  };

  const removeRule = (id: number) => {
    setRules(r => r.filter(x => x.id !== id));
  };

  const updateRule = (id: number, field: keyof RuleSet, value: string) => {
    setRules(r => r.map(x => x.id === id ? { ...x, [field]: value } : x));
  };

  const parsePaths = (s: string) =>
    s.split(/[\n,]/).map(p => p.trim()).filter(p => p.length > 0);

  const generated = useMemo(() => {
    const lines: string[] = [];
    rules.forEach((rule, i) => {
      if (i > 0) lines.push("");
      lines.push(`User-agent: ${rule.userAgent || "*"}`);
      parsePaths(rule.allow).forEach(p => lines.push(`Allow: ${p}`));
      parsePaths(rule.disallow).forEach(p => lines.push(`Disallow: ${p}`));
      if (rule.crawlDelay) lines.push(`Crawl-delay: ${rule.crawlDelay}`);
    });
    if (sitemapUrl.trim()) {
      lines.push("");
      lines.push(`Sitemap: ${sitemapUrl.trim()}`);
    }
    return lines.join("\n");
  }, [rules, sitemapUrl]);

  const download = () => {
    const blob = new Blob([generated], { type: "text/plain" });
    const url = createUrl(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "robots.txt";
    a.click();
  };

  return (
    
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {rules.map((rule, idx) => (
            <div key={rule.id} className="bg-surface border border-border p-5 rounded-2xl shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">Rule Set {idx + 1}</h3>
                {rules.length > 1 && (
                  <button type="button" onClick={() => removeRule(rule.id)} className="min-h-11 px-2 text-xs text-error hover:text-error/80 font-medium">Remove</button>
                )}
              </div>
              <div className="space-y-1">
                <label htmlFor={`builder-ua-${rule.id}`} className="text-xs font-medium text-text-3">User-agent</label>
                <input id={`builder-ua-${rule.id}`} className={inputClass} value={rule.userAgent} onChange={e => updateRule(rule.id, "userAgent", e.target.value)} placeholder="*" />
              </div>
              <div className="space-y-1">
                <label htmlFor={`builder-allow-${rule.id}`} className="text-xs font-medium text-text-3">Allow paths (comma or newline separated)</label>
                <textarea id={`builder-allow-${rule.id}`} className={`${inputClass} resize-none font-mono`} rows={2} value={rule.allow} onChange={e => updateRule(rule.id, "allow", e.target.value)} placeholder="/" />
              </div>
              <div className="space-y-1">
                <label htmlFor={`builder-disallow-${rule.id}`} className="text-xs font-medium text-text-3">Disallow paths (comma or newline separated)</label>
                <textarea id={`builder-disallow-${rule.id}`} className={`${inputClass} resize-none font-mono`} rows={2} value={rule.disallow} onChange={e => updateRule(rule.id, "disallow", e.target.value)} placeholder="/admin, /private" />
              </div>
              <div className="space-y-1">
                <label htmlFor={`builder-delay-${rule.id}`} className="text-xs font-medium text-text-3">Crawl-delay (seconds, optional)</label>
                <input id={`builder-delay-${rule.id}`} type="number" min={0} className={inputClass} value={rule.crawlDelay} onChange={e => updateRule(rule.id, "crawlDelay", e.target.value)} placeholder="e.g. 10" />
              </div>
            </div>
          ))}

          <button type="button" onClick={addRule} className="w-full min-h-12 py-3 border-2 border-dashed border-border rounded-xl text-text-3 hover:border-primary hover:text-primary transition-colors text-sm font-medium">
            + Add User-agent Rule Set
          </button>

          <div className="bg-surface border border-border p-5 rounded-2xl shadow-sm space-y-3">
            <label htmlFor="builder-sitemap-url" className="font-bold text-sm block">Sitemap URL</label>
            <input id="builder-sitemap-url" type="url" className={inputClass} value={sitemapUrl} onChange={e => setSitemapUrl(e.target.value)} placeholder="https://example.com/sitemap.xml" />
          </div>
        </div>

        <div className="bg-surface border border-border p-6 rounded-2xl shadow-sm space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-bold text-text-2 text-sm uppercase tracking-wider flex-1">Generated robots.txt</h2>
            <CopyButton text={generated} />
            <button type="button" onClick={download} className="min-h-11 px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:opacity-90 transition-opacity">
              Download
            </button>
          </div>
          <pre className="bg-bg border border-border rounded-xl p-4 font-mono text-sm text-text-3 overflow-x-auto whitespace-pre min-h-72">
            {generated}
          </pre>
        </div>
      </div>
    
  );
}
