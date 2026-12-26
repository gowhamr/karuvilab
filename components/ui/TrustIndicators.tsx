"use client";

import { Globe, Lock, UserMinus, WifiOff } from "lucide-react";
import { TOOL_COUNT } from "@/src/tool-registry";

const INDICATORS = [
  {
    icon: Lock,
    title: "Local-first core",
    desc: "Core file, PDF, image, and developer tools run directly in your browser.",
  },
  {
    icon: UserMinus,
    title: "No account needed",
    desc: `Open any of the ${TOOL_COUNT} utilities immediately without signing up.`,
  },
  {
    icon: Globe,
    title: "Explicit network tools",
    desc: "Live rates, speed tests, and optional lookups clearly state when they connect.",
  },
  {
    icon: WifiOff,
    title: "Offline-capable PWA",
    desc: "Cached local tools continue working after load when your connection drops.",
  },
];

export function TrustIndicators() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
      {INDICATORS.map((item) => (
        <div
          key={item.title}
          className="p-4 md:p-5 bg-surface border border-border rounded-card flex flex-col gap-3 transition-colors duration-150 hov:border-border-strong"
        >
          <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text shrink-0">
            <item.icon className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-text tracking-tight">
              {item.title}
            </h3>
            <p className="text-[13px] text-text-2 leading-relaxed">
              {item.desc}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
