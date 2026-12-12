"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, WifiOff, Cpu } from "lucide-react";
import { KVLogo } from "@/components/ui/KVLogo";
import { useFullscreenContext } from '@/src/contexts/FullscreenContext';

export function Footer() {
  const { isFullscreen } = useFullscreenContext();

  if (isFullscreen) return null;

  const navigationLinks = [
    { label: "All tools", href: "/all-tools" },
    { label: "Settings", href: "/settings" },
    { label: "Help & support", href: "/help" },
    { label: "About", href: "/about" },
  ];

  const legalLinks = [
    { label: "Privacy policy", href: "/privacy" },
    { label: "Terms of service", href: "/terms" },
    { label: "Cookie policy", href: "/cookies" },
    { label: "Affiliate disclosure", href: "/affiliate-disclosure" },
  ];

  return (
    <footer className="w-full bg-surface border-t border-border mt-auto pb-24 md:pb-10 z-content relative">
      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-10 flex flex-col md:flex-row md:justify-between gap-8 md:gap-12">
        
        {/* Brand & Core Architecture Summary */}
        <div className="flex flex-col gap-3 md:max-w-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 flex items-center justify-center">
              <KVLogo size="sm" withText={false} />
            </div>
            <span className="brand-wordmark text-lg tracking-tight text-text">
              KaruviLab
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-text-muted">
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" /> Offline PWA
            </span>
            <span aria-hidden="true">&bull;</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> Local-first core
            </span>
            <span aria-hidden="true">&bull;</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <Cpu className="w-3.5 h-3.5" aria-hidden="true" /> Browser runtime
            </span>
          </div>
        </div>

        {/* Resources */}
        <nav aria-label="Site navigation">
          <ul className="flex flex-col gap-2">
            {navigationLinks.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  prefetch={false}
                  className="text-sm font-medium text-text-2 hover:text-text hover:underline underline-offset-4 transition-colors inline-flex items-center min-h-11 w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8 mt-8 pt-6 border-t border-border">
        {/* Legal (One Row, 13px floor) */}
        <nav aria-label="Legal links">
          <ul className="flex flex-row flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-text-muted">
            <li aria-label="Copyright">&copy; {new Date().getFullYear()} KaruviLab</li>
            {legalLinks.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  prefetch={false}
                  className="inline-flex items-center min-h-11 hover:text-text hover:underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
