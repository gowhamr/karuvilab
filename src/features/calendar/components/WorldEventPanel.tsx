"use client";

import { WorldEvent } from "../world-events-db";
import { X, Globe, ExternalLink, Calendar } from "lucide-react";
import { m } from "framer-motion";
import { format } from "date-fns";
import { useState } from "react";
import { cn } from "@/src/lib/utils";

interface WorldEventPanelProps {
  event: WorldEvent;
  date: Date;
  onClose: () => void;
}

export function WorldEventPanel({ event, date, onClose }: WorldEventPanelProps) {
  const [activeTab, setActiveTab] = useState<'about' | 'history' | 'celebrate' | 'facts'>('about');

  return (
    <>
      {/* Backdrop */}
      <m.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-bg/70 backdrop-blur-sm z-modal-backdrop"
      />

      {/* Slide-in Panel */}
      <m.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 280 }}
        className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-surface/90 backdrop-blur-2xl border-l border-border/40 z-modal p-6 md:p-8 flex flex-col shadow-2xl overflow-y-auto no-scrollbar"
      >
        {/* Header Actions */}
        <div className="flex items-center justify-between mb-6">
          <span className="text-sm font-bold text-text-4 flex items-center gap-2 uppercase tracking-wider">
            <Globe className="w-4 h-4 text-primary" />
            World Event details
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close event details"
            className="min-w-11 min-h-11 rounded-xl bg-elevated hover:bg-hover border border-border/30 flex items-center justify-center text-text-3 hover:text-text active:scale-95 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Brand Banner */}
        <div className="flex items-start gap-4 mb-6">
          <span className="text-5xl md:text-6xl drop-shadow-md" role="img" aria-label={event.name}>
            {event.emoji}
          </span>
          <div className="space-y-1.5 flex-1 min-w-0">
            <h2 className="text-xl md:text-2xl font-black tracking-tight text-text leading-tight break-words">
              {event.name}
            </h2>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              <span className={cn(
                "px-2.5 py-0.5 rounded-full text-tiny font-black uppercase tracking-wider border",
                event.colors.bg,
                event.colors.border,
                event.colors.text
              )}>
                {event.category.replace('-', ' ')}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-tiny font-black uppercase tracking-wider bg-elevated text-text-3 border border-border/30">
                {event.importance}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-tiny font-black uppercase tracking-wider bg-elevated text-text-3 border border-border/30">
                {event.globalReach.replace('-', ' ')}
              </span>
            </div>
          </div>
        </div>

        {/* Date Display */}
        <div className="mb-6 px-4 py-3 bg-elevated border border-border/20 rounded-2xl flex items-center gap-3">
          <Calendar className="w-5 h-5 text-primary/80" />
          <div>
            <p className="text-xs font-bold text-text-4 uppercase tracking-wider leading-none">Date Observed</p>
            <p className="text-sm font-black text-text mt-1">{format(date, 'EEEE, MMMM d, yyyy')}</p>
          </div>
        </div>

        {/* Custom Segmented Tabs */}
        <div className="flex border-b border-border/20 mb-6 gap-2" role="tablist" aria-label="Event details tabs">
          {(['about', 'history', 'celebrate', 'facts'] as const).map((tab) => (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                "pb-3 min-h-11 text-xs font-black uppercase tracking-wider transition-all border-b-2 px-1 relative -bottom-[2px]",
                activeTab === tab 
                  ? "border-primary text-primary font-black" 
                  : "border-transparent text-text-4 hover:text-text-2 font-bold"
              )}
            >
              {tab === 'celebrate' ? 'Observe' : tab === 'facts' ? 'Fun Fact' : tab}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="flex-1 space-y-6">
          {activeTab === 'about' && (
            <div className="space-y-6">
              <p className="text-sm md:text-base text-text-2 leading-relaxed font-medium">
                {event.description.full}
              </p>
              
              <div className="p-5 bg-primary/[0.04] border border-primary/15 rounded-2xl">
                <p className="text-xs font-black uppercase tracking-wider text-primary mb-2">
                  Why We Celebrate
                </p>
                <p className="text-xs md:text-sm text-text-3 leading-relaxed">
                  {event.description.whyCelebrate}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <p className="text-xs md:text-sm text-text-2 leading-relaxed">
              {event.description.history}
            </p>
          )}

          {activeTab === 'celebrate' && (
            <p className="text-xs md:text-sm text-text-2 leading-relaxed">
              {event.description.howToObserve}
            </p>
          )}

          {activeTab === 'facts' && (
            <div className="p-5 bg-warning/5 border border-warning/20 rounded-2xl">
              <p className="text-sm font-bold text-warning flex items-center gap-2 mb-2">
                <span aria-hidden="true">💡</span> Did You Know?
              </p>
              <p className="text-xs md:text-sm text-text-2 leading-relaxed">
                {event.description.funFact}
              </p>
            </div>
          )}
        </div>

        {/* Footer Info / Links */}
        <div className="mt-8 pt-6 border-t border-border/20 space-y-4">
          {/* Tags */}
          <div className="flex flex-wrap gap-1.5">
            {event.tags.map((tag) => (
              <span
                key={tag}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-elevated border border-border/20 text-text-3"
              >
                #{tag}
              </span>
            ))}
          </div>

          {event.links && event.links.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-black uppercase tracking-wider text-text-4">Reference Links</p>
              <div className="flex flex-col gap-1.5">
                {event.links.map((link, idx) => (
                  <a
                    key={idx}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-primary hover:underline flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {link.label}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </m.div>
    </>
  );
}
