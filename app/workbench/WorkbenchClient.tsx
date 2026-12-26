"use client";

import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { ALL_TOOLS, ToolEntry } from "@/src/tool-registry";
import { Plus, X, Columns, Search, AppWindow } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { ToolIcon } from "@/components/ui/Icons";
import { m, AnimatePresence } from "framer-motion";
import { useWorkbenchTouch } from "./useWorkbenchTouch";
import { useFocusTrap } from "@/src/lib/a11y/useFocusTrap";

interface Tab {
  id: string;
  tool: ToolEntry;
}

export default function WorkbenchClient() {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [splitTabId, setSplitTabId] = useState<string | null>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const pickerRef = useRef<HTMLDivElement>(null);
  useFocusTrap(pickerRef, isPickerOpen);

  useEffect(() => {
    if (!isPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsPickerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPickerOpen]);

  const activeTab = tabs.find(t => t.id === activeTabId);
  const splitTab = tabs.find(t => t.id === splitTabId);

  const filteredTools = useMemo(() => {
    const query = searchQuery.toLowerCase();
    if (!query) return ALL_TOOLS;
    return ALL_TOOLS.filter(t => 
      t.name.toLowerCase().includes(query) || 
      t.desc.toLowerCase().includes(query)
    );
  }, [searchQuery]);

  const addTab = useCallback((tool: ToolEntry) => {
    const newTab: Tab = { id: Date.now().toString(), tool };
    setTabs(prev => [...prev, newTab]);
    setActiveTabId(newTab.id);
    setIsPickerOpen(false);
  }, []);

  const removeTab = useCallback((id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setTabs(prev => {
      const remaining = prev.filter(t => t.id !== id);
      setActiveTabId(curr => {
        if (curr === id) {
          return remaining.length > 0 ? remaining[remaining.length - 1]?.id ?? null : null;
        }
        return curr;
      });
      return remaining;
    });
    setSplitTabId(curr => curr === id ? null : curr);
  }, []);

  const toggleSplit = useCallback((id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSplitTabId(curr => curr === id ? null : id);
  }, []);

  const { handleTouchStart, handleTouchEnd } = useWorkbenchTouch({
    tabs,
    activeTabId,
    setActiveTabId
  });

  return (
    <div className="flex flex-col h-[calc(100dvh-3.75rem-5rem-env(safe-area-inset-bottom,0px))] md:h-[calc(100dvh-4.5rem)] w-full bg-bg overflow-hidden">
      {/* Top Bar */}
      <div className="h-14 shrink-0 bg-surface border-b border-border flex items-center px-3 gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 min-w-max pr-2">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              className={cn(
                "group relative h-11 flex items-center rounded-btn border transition-colors select-none",
                activeTabId === tab.id 
                  ? "bg-primary/10 border-primary/30 text-accent-text" 
                  : "bg-bg border-border text-text-2 hov:bg-surface-elevated hov:text-text"
              )}
            >
              <button
                type="button"
                onClick={() => setActiveTabId(tab.id)}
                className="h-full flex items-center gap-2 pl-3 pr-2 text-sm font-medium rounded-l-btn outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <ToolIcon category={tab.tool.category} toolId={tab.tool.id} className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-[120px]">{tab.tool.name}</span>
              </button>
              
              <div className="flex items-center gap-0.5 pr-1 shrink-0">
                {tabs.length > 1 && (
                  <button
                    type="button"
                    title={splitTabId === tab.id ? "Close split view" : "Split view"}
                    aria-label={splitTabId === tab.id ? `Close split view for ${tab.tool.name}` : `Open ${tab.tool.name} in split view`}
                    aria-pressed={splitTabId === tab.id}
                    onClick={(e) => toggleSplit(tab.id, e)}
                    className={cn(
                      "min-w-11 min-h-11 w-11 h-11 rounded-md flex items-center justify-center hov:bg-surface-elevated transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                      splitTabId === tab.id && "bg-primary/15 text-accent-text"
                    )}
                  >
                    <Columns className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  title="Close tab"
                  aria-label={`Close ${tab.tool.name} tab`}
                  onClick={(e) => removeTab(tab.id, e)}
                  className="min-w-11 min-h-11 w-11 h-11 rounded-md flex items-center justify-center hov:bg-danger/15 hov:text-danger-text transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              
              {activeTabId === tab.id && (
                <m.div layoutId="workbench-active" className="absolute bottom-0 left-3 right-3 h-0.5 bg-primary rounded-t-full pointer-events-none" />
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={() => setIsPickerOpen(true)}
            aria-label="Add tool to workbench"
            title="Add tool"
            className="min-w-11 min-h-11 w-11 h-11 ml-1 flex items-center justify-center rounded-btn border border-dashed border-border-strong text-text-2 hov:border-primary hov:text-accent-text hov:bg-primary/5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Workspace Area */}
      <div 
        className="flex-1 flex overflow-hidden relative bg-bg"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {tabs.length === 0 && !isPickerOpen && (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
            <div className="w-16 h-16 bg-surface border border-border rounded-2xl flex items-center justify-center mb-5 text-text-muted">
              <AppWindow className="w-8 h-8" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-text mb-2">Workbench</h1>
            <p className="text-sm text-text-2 max-w-md leading-relaxed">
              Open multiple browser tools in tabs or side-by-side split view while keeping state in your browser.
            </p>
            <button 
              type="button"
              onClick={() => setIsPickerOpen(true)}
              className="mt-6 min-h-11 px-5 py-2.5 bg-primary hov:bg-primary-hover text-white rounded-btn text-sm font-medium transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add tool</span>
            </button>
          </div>
        )}

        {/* Iframe Viewers */}
        {activeTab && (
          <div className={cn("flex-1 h-full border-r border-border transition-all", splitTab ? "w-1/2 hidden md:block" : "w-full")}>
            <iframe 
              src={`${process.env.NEXT_PUBLIC_BASE_PATH || ''}${activeTab.tool.href}?embed=true`} 
              className="w-full h-full border-none"
              title={activeTab.tool.name}
            />
          </div>
        )}
        
        {splitTab && (
          <div className="flex-1 h-full w-full md:w-1/2">
            <iframe 
              src={`${process.env.NEXT_PUBLIC_BASE_PATH || ''}${splitTab.tool.href}?embed=true`} 
              className="w-full h-full border-none"
              title={splitTab.tool.name}
            />
          </div>
        )}

        {/* Tool Picker Overlay */}
        <AnimatePresence>
          {isPickerOpen && (
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsPickerOpen(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm z-modal flex flex-col p-4 md:p-12"
            >
              <div
                ref={pickerRef}
                role="dialog"
                aria-modal="true"
                aria-label="Add tool to workbench"
                onClick={(e) => e.stopPropagation()}
                className="max-w-3xl w-full mx-auto bg-surface border border-border shadow-2xl rounded-3xl flex flex-col max-h-full overflow-hidden"
              >
                <div className="p-4 border-b border-border flex items-center gap-3">
                  <Search className="w-5 h-5 text-text-muted shrink-0" aria-hidden="true" />
                  <input 
                    autoFocus
                    aria-label="Search tools to add"
                    placeholder="Search tools to add..."
                    className="flex-1 bg-transparent outline-none text-base font-medium text-text placeholder:text-text-muted"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <button 
                    type="button"
                    aria-label="Close tool picker"
                    onClick={() => setIsPickerOpen(false)}
                    className="min-w-11 min-h-11 w-11 h-11 rounded-btn hov:bg-surface-elevated flex items-center justify-center shrink-0 text-text-muted hov:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
                  {filteredTools.map(tool => (
                    <button
                      type="button"
                      key={tool.id}
                      onClick={() => addTab(tool)}
                      className="min-h-14 flex items-center gap-3 p-3 text-left rounded-card bg-bg hov:bg-surface-elevated border border-border hov:border-border-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                        <ToolIcon category={tool.category} toolId={tool.id} className="w-5 h-5 text-accent-text" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium text-sm text-text truncate">{tool.name}</div>
                        <div className="text-[13px] text-text-2 truncate">{tool.desc}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
