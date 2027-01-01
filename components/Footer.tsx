"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, WifiOff, Cpu } from "lucide-react";
import { KVLogo } from "@/components/ui/KVLogo";
import { CATEGORIES } from "@/src/shell-registry";
import { useFullscreenContext } from '@/src/contexts/FullscreenContext';

export function Footer() {
  const { isFullscreen } = useFullscreenContext();

  if (isFullscreen) return null;

  const workspaceLinks = [
    { label: "All Tools", href: "/all-tools/" },
    { label: "Workbench", href: "/workbench/" },
    { label: "Favorites", href: "/favorites/" },
    { label: "Settings", href: "/settings/" },
  ];

  const resourceLinks = [
    { label: "Blog", href: "/blog/" },
    { label: "Help & support", href: "/help/" },
    { label: "About", href: "/about/" },
    { label: "Contact", href: "/contact/" },
  ];

  const legalLinks = [
    { label: "Privacy policy", href: "/privacy/" },
    { label: "Terms of service", href: "/terms/" },
    { label: "Cookie policy", href: "/cookies/" },
    { label: "Disclaimer", href: "/disclaimer/" },
    { label: "Affiliate disclosure", href: "/affiliate-disclosure/" },
  ];

  return (
    <footer className="w-full bg-surface border-t border-border mt-auto pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:pb-10">
      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
        
        {/* Brand & Core Architecture Summary */}
        <div className="flex flex-col gap-3 lg:col-span-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 flex items-center justify-center shrink-0">
              <KVLogo size="sm" withText={false} />
            </div>
            <span className="brand-wordmark text-lg tracking-tight text-text">
              KaruviLab
            </span>
          </div>
          <p className="text-sm text-text-2 leading-relaxed max-w-xs">
            Browser-native utilities for files, PDFs, images, code, and calculations.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-text-muted pt-1">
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

        {/* Categories */}
        <nav aria-label="Tool categories" className="lg:col-span-4">
          <p className="text-[13px] font-medium text-text-muted mb-2">Categories</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5">
            {CATEGORIES.map((cat) => (
              <li key={cat.id}>
                <Link
                  href={cat.href}
                  prefetch={false}
                  className="text-sm font-medium text-text-2 hov:text-text hov:underline underline-offset-4 transition-colors inline-flex items-center min-h-11 min-w-11 w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                >
                  {cat.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Workspace */}
        <nav aria-label="Workspace navigation" className="lg:col-span-2">
          <p className="text-[13px] font-medium text-text-muted mb-2">Workspace</p>
          <ul className="flex flex-col gap-0.5">
            {workspaceLinks.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  prefetch={false}
                  className="text-sm font-medium text-text-2 hov:text-text hov:underline underline-offset-4 transition-colors inline-flex items-center min-h-11 min-w-11 w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Resources */}
        <nav aria-label="Site navigation" className="lg:col-span-2">
          <p className="text-[13px] font-medium text-text-muted mb-2">Resources</p>
          <ul className="flex flex-col gap-0.5">
            {resourceLinks.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  prefetch={false}
                  className="text-sm font-medium text-text-2 hov:text-text hov:underline underline-offset-4 transition-colors inline-flex items-center min-h-11 min-w-11 w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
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
          <ul className="flex flex-row flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-text-muted">
            <li>&copy; {new Date().getFullYear()} KaruviLab</li>
            {legalLinks.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  prefetch={false}
                  className="inline-flex items-center min-h-11 hov:text-text hov:underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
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
