"use client";

import { memo } from "react";
import { Lock, UserMinus, WifiOff, ArrowRight } from "lucide-react";
import Link from "next/link";
import { SearchBar } from "@/components/ui/search/SearchBar";
import { m } from "framer-motion";
import { TOOL_COUNT } from "@/src/shell-registry";

const TRUST_ITEMS = [
  { icon: Lock, text: "Local-first core" },
  { icon: UserMinus, text: "No account required" },
  { icon: WifiOff, text: "Offline-capable PWA" },
];

interface HomeHeroProps {
  isReturning?: boolean;
}

export const HomeHero = memo(function HomeHero({ isReturning = false }: HomeHeroProps) {
  return (
    <section
      aria-label="KaruviLab overview"
      className="bg-bg border-b border-border"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-8 pb-8 md:pt-12 md:pb-10">
        <m.div
          initial={{ y: 8 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-3xl space-y-5"
        >
          {/* Headline (LCP Element — plain category + user framing, weight 500) */}
          <h1 className="font-medium tracking-[-0.03em] text-text text-balance text-3xl sm:text-4xl md:text-[2.75rem] lg:text-[3.25rem] leading-[1.08]">
            Browser tools for files, code, PDFs, and images
          </h1>

          {/* Sub-copy with verified hard fact & accurate network scope */}
          <p className="text-base sm:text-lg text-text-2 max-w-2xl leading-relaxed font-normal">
            {isReturning
              ? `${TOOL_COUNT} utilities ready in your browser without an account. Resume a tool below or search by file type and task.`
              : `${TOOL_COUNT} utilities built to run in your browser without an account. Core file, PDF, image, and developer tools process locally; network-enabled utilities state when they connect.`}
          </p>

          {/* Primary action + Search bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            <Link
              href="/all-tools/"
              className="inline-flex items-center justify-center gap-2 min-h-12 h-12 px-5 rounded-btn bg-primary text-white text-base font-medium tracking-tight transition-[transform,background-color] duration-150 hov:bg-primary-hover hov:-translate-y-px active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg shrink-0"
            >
              <span>Browse all tools</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>

            <div className="flex-1 max-w-md">
              <SearchBar variant="hero" />
            </div>
          </div>

          {/* Factual trust indicators */}
          <ul
            aria-label="Platform capabilities"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-[13px] font-medium text-text-muted"
          >
            {TRUST_ITEMS.map((item) => (
              <li key={item.text} className="flex items-center gap-2">
                <item.icon className="w-4 h-4 text-accent-text shrink-0" aria-hidden="true" />
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </m.div>
      </div>
    </section>
  );
});

HomeHero.displayName = "HomeHero";
