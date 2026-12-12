"use client";

import { useState, useMemo, memo, useEffect } from "react";
import dynamic from "next/dynamic";
import { 
  Sun, Shield, Sparkles,
  RefreshCw,
  ChevronRight, ArrowLeft,
  History as HistoryIcon, Search,
  HelpCircle, Download, Terminal, Globe
} from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { useIsHydrated, useSettingsStore } from "@/src/store/settings/store";
import Link from "next/link";
import { cn } from "@/src/lib/utils";
import { formatBytes } from "@/src/utils";

// --- Lazy Load Sections ---
const SectionSkeleton = () => <div className="animate-pulse space-y-4"><div className="h-8 w-1/3 bg-surface rounded-lg" /><div className="h-32 w-full bg-surface rounded-2xl" /><div className="h-32 w-full bg-surface rounded-2xl" /></div>;

const AppearanceSection = dynamic(() => import("./sections/AppearanceSection").then(m => m.AppearanceSection), { ssr: false, loading: () => <SectionSkeleton /> });
const AccessibilitySection = dynamic(() => import("./sections/AccessibilitySection").then(m => m.AccessibilitySection), { ssr: false, loading: () => <SectionSkeleton /> });
const PrivacySection = dynamic(() => import("./sections/PrivacySection").then(m => m.PrivacySection), { ssr: false, loading: () => <SectionSkeleton /> });
const HistorySection = dynamic(() => import("./sections/HistorySection").then(m => m.HistorySection), { ssr: false, loading: () => <SectionSkeleton /> });
const HelpSection = dynamic(() => import("./sections/HelpSection").then(m => m.HelpSection), { ssr: false, loading: () => <SectionSkeleton /> });
const WorldClockSection = dynamic(() => import("./sections/WorldClockSection").then(m => m.WorldClockSection), { ssr: false, loading: () => <SectionSkeleton /> });
const PWAInstallSection = dynamic(() => import("./sections/PWAInstallSection").then(m => m.PWAInstallSection), { ssr: false, loading: () => <SectionSkeleton /> });
const DeveloperSection = dynamic(() => import("./sections/DeveloperSection").then(m => m.DeveloperSection), { ssr: false, loading: () => <SectionSkeleton /> });

const MENU_ITEMS = [
  { id: 'appearance', label: 'Appearance', icon: Sun, desc: 'Themes & modes', group: 'Personalization' },
  { id: 'accessibility', label: 'Accessibility', icon: Sparkles, desc: 'Reduced motion, font size', group: 'Personalization' },
  { id: 'world_clock', label: 'World Clock', icon: Globe, desc: 'Clock preferences', group: 'Tools' },
  { id: 'privacy', label: 'Data & Privacy', icon: Shield, desc: 'Storage, reset', group: 'Application' },
  { id: 'pwa', label: 'Install App', icon: Download, desc: 'Install as offline app', group: 'Application' },
  { id: 'developer', label: 'Developer Mode', icon: Terminal, desc: 'Performance inspector, capabilities, RPC metrics', group: 'Advanced' },
  { id: 'history', label: 'Calc History', icon: HistoryIcon, desc: 'Saved calculations', group: 'History' },
  { id: 'help', label: 'Support & FAQ', icon: HelpCircle, desc: 'Security, help', group: 'Support' },
];

export default function SettingsClient() {
  const isHydrated = useIsHydrated();
  const theme = useSettingsStore(s => s.appearance.theme);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [storageUsage, setStorageUsage] = useState<string>("...");

  useEffect(() => {
    if (!isHydrated) return;
    if (activeSection === null && typeof window !== "undefined" && window.innerWidth >= 1024) {
      Promise.resolve().then(() => {
        setActiveSection("appearance");
      });
    }
  }, [isHydrated, activeSection]);

  // Storage estimation
  useEffect(() => {
    if (!isHydrated) return;
    
    async function estimateStorage() {
      if ('storage' in navigator && 'estimate' in navigator.storage) {
        try {
          const { usage } = await navigator.storage.estimate();
          setStorageUsage(formatBytes(usage || 0));
        } catch {
          setStorageUsage("Unknown");
        }
      } else {
        setStorageUsage("N/A");
      }
    }
    
    estimateStorage();
  }, [isHydrated, activeSection]);

  const developerMode = useSettingsStore(s => s.privacy.developerMode);

  const indicators = useMemo(() => ({
    appearance: theme.charAt(0).toUpperCase() + theme.slice(1),
    accessibility: "",
    privacy: storageUsage,
    developer: developerMode ? "Active" : "Off",
    history: "",
    help: "v2.1"
  }), [theme, storageUsage, developerMode]);

  const filteredItems = useMemo(() => {
    if (!searchQuery) return MENU_ITEMS;
    const q = searchQuery.toLowerCase();
    return MENU_ITEMS.filter(item => 
      item.label.toLowerCase().includes(q) || 
      item.desc.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const groupedItems = useMemo(() => {
    const groups: Record<string, typeof MENU_ITEMS> = {};
    filteredItems.forEach(item => {
      const groupName = item.group;
      if (!groups[groupName]) {
        groups[groupName] = [];
      }
      groups[groupName].push(item);
    });
    return groups;
  }, [filteredItems]);

  if (!isHydrated) {
    return (
      <div className="flex flex-col lg:flex-row gap-12 animate-pulse">
        <div className="w-full lg:w-80 space-y-4">
          <div className="h-8 w-32 bg-surface rounded-lg" />
          <div className="space-y-2">
            {[1,2,3,4].map(i => <div key={i} className="h-14 w-full bg-surface rounded-2xl" />)}
          </div>
        </div>
        <div className="flex-1 space-y-8">
           <div className="h-full w-full bg-surface rounded-5xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 min-h-screen pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-0">
      
      {/* ── Sidebar Navigation ─────────────────────────────────────────── */}
      <aside className={cn("w-full lg:w-80 flex-shrink-0 space-y-6", activeSection ? "hidden lg:block" : "block")}>
        <div className="space-y-5">
          <div className="space-y-4">
            <Link 
              href="/"
              className="min-h-11 inline-flex items-center gap-2 px-2 -mx-2 text-sm font-medium text-text-2 hov:text-accent-text rounded-btn transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to dashboard</span>
            </Link>

            {!activeSection && (
              <h1 className="text-2xl font-semibold tracking-tight text-text lg:hidden">Settings</h1>
            )}

            <div className="relative group">
              <div className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-text-muted group-focus-within:text-accent-text transition-colors">
                <Search className="w-4 h-4" aria-hidden="true" />
              </div>
              <input 
                type="text"
                placeholder="Search settings..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search settings"
                className="w-full min-h-11 h-11 pl-10 pr-4 bg-bg-input border border-border rounded-input text-sm text-text placeholder:text-text-muted focus:border-border-focus focus:ring-2 focus:ring-border-focus/20 outline-none transition-colors"
              />
            </div>
          </div>
          
          <nav className="space-y-6 lg:max-h-[calc(100vh-250px)] lg:overflow-y-auto no-scrollbar" aria-label="Settings Categories">
            {Object.entries(groupedItems).map(([group, items]) => (
              <div key={group} className="space-y-1.5">
                <h2 className="text-[13px] font-medium text-text-muted px-3">{group}</h2>
                <div className="space-y-1">
                  {items.map((item) => {
                    const indicator = indicators[item.id as keyof typeof indicators];
                    const isActive = activeSection === item.id;
                    
                    return (
                      <button
                        type="button"
                        key={item.id}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => setActiveSection(item.id)}
                        className={cn(
                          "w-full min-h-14 group flex items-center gap-3 p-3 rounded-card transition-colors text-left relative outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                          isActive 
                            ? "bg-primary text-white" 
                            : "hov:bg-surface-elevated text-text-2 hov:text-text"
                        )}
                      >
                        <div className={cn(
                          "w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors",
                          isActive ? "bg-white/20 text-white" : "bg-surface border border-border text-text-2 group-hover:text-accent-text"
                        )}>
                          <item.icon className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-sm font-medium leading-snug">{item.label}</div>
                            {indicator && (
                              <span className={cn(
                                "text-[13px] font-medium px-2 py-0.5 rounded-full shrink-0",
                                isActive ? "bg-white/20 text-white" : "bg-primary/10 text-accent-text"
                              )}>
                                {indicator}
                              </span>
                            )}
                          </div>
                          <div className={cn("text-[13px] truncate mt-0.5", isActive ? "text-white/90" : "text-text-muted")}>
                            {item.desc}
                          </div>
                        </div>
                        {isActive && (
                          <ChevronRight className="w-4 h-4 opacity-80 shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {filteredItems.length === 0 && (
              <div className="px-4 py-8 text-center space-y-2">
                <p className="text-sm font-medium text-text">No results found</p>
                <p className="text-[13px] text-text-muted">Try searching for theme, cache, or privacy.</p>
              </div>
            )}
          </nav>
        </div>

        <div className="hidden lg:block p-5 bg-surface border border-border rounded-card space-y-2">
           <p className="text-[13px] font-medium text-accent-text flex items-center gap-2">
             <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
             <span>Local-first app</span>
           </p>
           <p className="text-[13px] text-text-2 leading-relaxed">
             Settings are updated instantly and stored strictly on your device.
           </p>
        </div>
      </aside>

      {/* ── Active Section Content ────────────────────────────────────────── */}
      <div className={cn("flex-1 min-w-0 lg:pb-0", activeSection ? "block" : "hidden lg:block")}>
        <AnimatePresence mode="wait">
          {!activeSection ? (
            <div key="empty" className="hidden lg:flex flex-col items-center justify-center min-h-128 text-center space-y-4 text-text-muted">
              <Shield className="w-12 h-12 opacity-30" aria-hidden="true" />
              <p className="font-medium">Select a category to view settings</p>
            </div>
          ) : (
            <m.div
              key={activeSection}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="bg-surface border border-border rounded-2xl lg:rounded-3xl p-4 sm:p-6 lg:p-8 relative overflow-hidden"
            >
              <header className="mb-6 lg:mb-8 space-y-3 relative z-content">
                <button 
                  type="button"
                  onClick={() => setActiveSection(null)}
                  className="lg:hidden min-h-11 inline-flex items-center gap-2 px-2 -mx-2 text-sm font-medium text-text-2 hov:text-text rounded-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Settings menu</span>
                </button>
                <div className="flex items-center gap-4">
                  <div className="hidden lg:flex w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 items-center justify-center text-accent-text shrink-0">
                     {(() => {
                       const Icon = MENU_ITEMS.find(m => m.id === activeSection)?.icon || Sun;
                       return <Icon className="w-6 h-6" aria-hidden="true" />;
                     })()}
                  </div>
                  <div>
                    <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-text">
                      {MENU_ITEMS.find(m => m.id === activeSection)?.label}
                    </h1>
                    <p className="hidden lg:block text-[13px] font-medium text-text-muted mt-0.5">
                      {MENU_ITEMS.find(m => m.id === activeSection)?.group}
                    </p>
                  </div>
                </div>
                <p className="hidden lg:block text-sm text-text-2 max-w-2xl leading-relaxed">
                  {MENU_ITEMS.find(m => m.id === activeSection)?.desc}. These preferences are synced across your local sessions automatically.
                </p>
              </header>
  
              <div className="relative z-content min-h-96">
                {activeSection === 'appearance' && <AppearanceSection />}
                {activeSection === 'accessibility' && <AccessibilitySection />}
                {activeSection === 'world_clock' && <WorldClockSection />}
                {activeSection === 'privacy' && <PrivacySection />}
                {activeSection === 'pwa' && <PWAInstallSection />}
                {activeSection === 'developer' && <DeveloperSection />}
                {activeSection === 'history' && <HistorySection />}
                {activeSection === 'help' && <HelpSection />}
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>

    </div>
  );
}
