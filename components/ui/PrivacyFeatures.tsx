"use client";

import { EyeOff, Globe, HardDrive, ArrowRight } from "lucide-react";
import Link from "next/link";
import { TOOL_COUNT } from "@/src/tool-registry";

const FEATURES = [
  {
    icon: HardDrive,
    title: "Local-first processing",
    desc: "Core PDF, image, file, and developer tools run directly in your browser without uploading your inputs to KaruviLab servers.",
  },
  {
    icon: EyeOff,
    title: "No account or ad trackers",
    desc: `Use all ${TOOL_COUNT} utilities without signing in. Saved preferences and tool drafts stay in your browser storage, with zero third-party ad scripts.`,
  },
  {
    icon: Globe,
    title: "Explicit network disclosures",
    desc: "Tools that connect externally—such as Currency Converter, Internet Speed Test, optional breach prefix checks, API Tester, and feedback forms—clearly state when they do.",
  },
];

export function PrivacyFeatures() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {FEATURES.map((f) => (
          <div
            key={f.title}
            className="flex items-start gap-4 md:flex-col md:items-start p-5 md:p-6 bg-surface border border-border rounded-card transition-colors duration-150 hov:border-border-strong"
          >
            <div className="w-10 h-10 shrink-0 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text">
              <f.icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base md:text-lg font-medium text-text tracking-tight">
                {f.title}
              </h3>
              <p className="text-sm text-text-2 leading-relaxed">
                {f.desc}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-surface-elevated border border-border rounded-card p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2">
          <h2 className="text-xl md:text-2xl font-medium tracking-tight leading-snug text-text">
            Built around browser execution and transparent disclosures.
          </h2>
          <p className="text-sm md:text-base text-text-2 leading-relaxed max-w-2xl">
            Core tools process files locally and work offline after load. Network-enabled utilities and optional feedback submissions (via Cloudflare Turnstile and Resend) are documented in full.
          </p>
        </div>
        <Link
          href="/privacy/"
          className="w-full md:w-auto min-h-11 px-5 bg-primary text-white rounded-btn font-medium text-sm transition-[background-color,transform] duration-150 hov:bg-primary-hover active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <span>Read privacy policy</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
