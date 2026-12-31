// components/ui/search/SearchOverlay.tsx
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { searchTools } from '@/src/lib/search/searchEngine';
import { searchSystemActions } from '@/src/lib/search/systemActions';
import { useSearchStore } from '@/src/store/useSearchStore';
import { useFavoriteStore } from '@/src/store/useFavoriteStore';
import { ALL_TOOLS, findToolById } from '@/src/tool-registry';
import { SearchResults } from './SearchResults';
import { Search, X, Clipboard } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { cn } from "@/src/lib/utils";
import { useFocusTrap } from '@/src/lib/a11y/useFocusTrap';

interface SearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
}

export function SearchOverlay({ isOpen, onClose, initialQuery = "" }: SearchOverlayProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useFocusTrap(containerRef, isOpen);
  
  const [query, setQuery] = useState(initialQuery);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  
  const { 
    recentQueries, 
    popularToolsMap, 
    addRecentQuery, 
    removeRecentQuery, 
    clearRecentQueries, 
    incrementToolVisit 
  } = useSearchStore(useShallow(s => ({
    recentQueries: s.recentQueries,
    popularToolsMap: s.popularTools,
    addRecentQuery: s.addRecentQuery,
    removeRecentQuery: s.removeRecentQuery,
    clearRecentQueries: s.clearRecentQueries,
    incrementToolVisit: s.incrementToolVisit
  })));

  const favorites = useFavoriteStore(s => s.favorites);

  // Compute favorite tools only while overlay is open (O(1) Map lookups)
  const favoriteTools = useMemo(() => {
    if (!isOpen) return [];
    return favorites
      .map(id => findToolById(id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
  }, [isOpen, favorites]);

  // Compute popular tools for zero-state only while overlay is open
  const popularTools = useMemo(() => {
    if (!isOpen) return [];
    const favSet = new Set(favorites);
    const visitedIds = Object.entries(popularToolsMap)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id)
      .filter((id) => !favSet.has(id));
    const visitedSet = new Set(visitedIds);

    const out: NonNullable<ReturnType<typeof findToolById>>[] = [];
    for (const id of visitedIds) {
      if (out.length >= 8) break;
      const tool = findToolById(id);
      if (tool) out.push(tool);
    }
    if (out.length < 8) {
      for (const tool of ALL_TOOLS) {
        if (out.length >= 8) break;
        if (tool.popular && !favSet.has(tool.id) && !visitedSet.has(tool.id)) {
          out.push(tool);
        }
      }
    }
    return out;
  }, [isOpen, popularToolsMap, favorites]);

  // Check if system command
  const isSystemAction = query.trim().startsWith('>');
  const systemActions = useMemo(() => (isOpen && isSystemAction ? searchSystemActions(query) : []), [isOpen, query, isSystemAction]);

  // Execute search only while overlay is open
  const results = useMemo(() => (isOpen && !isSystemAction ? searchTools(query) : []), [isOpen, query, isSystemAction]);

  const handleSystemAction = (actionId: string) => {
    const action = systemActions.find(a => a.id === actionId);
    if (action) {
      if (action.href) {
        router.push(action.href);
      } else {
        action.action();
      }
      onClose();
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0]!;
      setQuery(`> process ${file.name}`);
      // Wait for a bit to let the query update visually before auto-routing
      if (dropTimerRef.current) clearTimeout(dropTimerRef.current);
      dropTimerRef.current = setTimeout(async () => {
        // Auto-detect based on extension or mime
        const ext = file.name.split('.').pop()?.toLowerCase();
        let toolId = '';
        if (ext === 'pdf') toolId = 'merge-pdf';
        else if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'].includes(ext || '')) toolId = 'image-resizer';
        else if (ext === 'json') toolId = 'json-formatter';
        else if (ext === 'csv') toolId = 'csv-to-json';
        else if (ext === 'xml') toolId = 'xml-formatter';
        else if (ext === 'sql') toolId = 'sql-formatter';
        
        const tool = toolId ? findToolById(toolId) : undefined;
        if (tool) {
           router.push(tool.href);
           onClose();
        } else {
           router.push('/all-tools/');
           onClose();
        }
      }, 500);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  useEffect(() => {
    if (isOpen) {
      Promise.resolve().then(() => {
        // Seed from initialQuery (e.g. clipboard text from Paste & Detect)
        // If no pending query, start blank as before
        setQuery(initialQuery ?? '');
        setFocusedIndex(-1);
      });
      // Autofocus input
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => {
        const input = inputRef.current;
        if (input) input.focus();
      }, 50);
    } else {
      const input = inputRef.current;
      if (input) input.blur();
    }
    return () => {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      if (dropTimerRef.current) clearTimeout(dropTimerRef.current);
    };
  }, [isOpen, initialQuery]);

  // Keep keyboard-focused option scrolled into view
  useEffect(() => {
    if (!isOpen || focusedIndex < 0) return;
    const el = document.getElementById(`search-result-${focusedIndex}`);
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, focusedIndex, results.length, systemActions.length]);

  const handleSelect = (toolId: string) => {
    const tool = findToolById(toolId);
    if (tool) {
      if (query.trim()) addRecentQuery(query);
      incrementToolVisit(toolId);
      router.push(tool.href);
      onClose();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }

    const totalItems = isSystemAction ? systemActions.length : results.length;
    if (!query.trim() && totalItems === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIndex(prev => (prev < totalItems - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIndex(prev => (prev > 0 ? prev - 1 : prev));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isSystemAction) {
        if (focusedIndex >= 0 && focusedIndex < systemActions.length) {
          handleSystemAction(systemActions[focusedIndex]!.id);
        } else if (systemActions.length > 0) {
          handleSystemAction(systemActions[0]!.id);
        }
      } else {
        if (focusedIndex >= 0 && focusedIndex < results.length && results[focusedIndex]) {
          handleSelect(results[focusedIndex]!.tool.id);
        } else if (results.length > 0 && results[0]) {
          handleSelect(results[0]!.tool.id);
        }
      }
    }
  };

  const handleDialogKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  // Prevent background scrolling when open
  useEffect(() => {
    if (!isOpen) return;
    const onGlobalEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onGlobalEsc);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onGlobalEsc);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {/* NOTE: z-modal shared across modal overlays (SearchOverlay, QRModal, TimezoneSearchModal, SessionRestoredBanner). Safe because only one modal renders at a time. */}
      {isOpen && (
        <>
          {/* Backdrop */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-modal-backdrop bg-mat-base/80 sm:bg-black/85 sm:backdrop-blur-md cursor-pointer"
            onClick={onClose}
          />

          {/* Modal Container */}
          <div className="fixed inset-0 z-modal flex flex-col sm:p-4 md:p-12 lg:p-24 pointer-events-none">
              <m.div
              role="dialog"
              aria-modal="true"
              aria-label="Search tools"
              ref={containerRef}
              initial={{ y: -8, scale: 0.98 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: -8, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className={cn(
                "flex-1 sm:flex-none flex flex-col pointer-events-auto",
                "w-full overflow-hidden",
                "bg-mat-base sm:bg-mat-surface",
                "sm:rounded-2xl sm:max-w-2xl sm:mx-auto",
                "sm:max-h-full",
                "sm:border sm:border-mat-border sm:shadow-2xl"
              )}
              onClick={e => e.stopPropagation()}
              onKeyDown={handleDialogKeyDown}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
            >
              {/* Search Input Header */}
              <div className="flex-shrink-0 flex items-center min-h-14 pt-[env(safe-area-inset-top,0px)] px-4 border-b border-mat-border bg-mat-surface">
                {isSystemAction ? (
                  <span className="text-xl font-bold text-accent-text mr-2" aria-hidden="true">{'>'}</span>
                ) : (
                  <Search className="w-5 h-5 text-text-muted shrink-0" aria-hidden="true" />
                )}
                <input
                  ref={inputRef}
                  id="search-overlay-input"
                  type="search"
                  enterKeyHint="search"
                  aria-label="Search tools"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={results.length > 0 || isSystemAction}
                  aria-haspopup="listbox"
                  aria-controls={results.length > 0 || isSystemAction ? "search-results-list" : undefined}
                  aria-activedescendant={focusedIndex >= 0 ? `search-result-${focusedIndex}` : undefined}
                  value={query}
                  onChange={e => {
                    setQuery(e.target.value);
                    setFocusedIndex(-1);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={`Search ${ALL_TOOLS.length} tools or paste JSON, JWT, SQL...`}
                  className="flex-1 h-full bg-transparent border-none outline-none text-base font-medium text-text placeholder:text-text-muted px-3 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
                  autoComplete="off"
                  spellCheck={false}
                  autoCorrect="off"
                />
                {!query && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const text = await navigator.clipboard.readText();
                        if (text) {
                          setQuery(text);
                          setFocusedIndex(-1);
                        }
                      } catch {}
                    }}
                    aria-label="Paste from clipboard"
                    className="flex items-center gap-1 min-h-11 px-2.5 py-1 text-[13px] font-medium text-accent-text hov:bg-primary/10 rounded-lg transition-colors mr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <Clipboard className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Paste</span>
                  </button>
                )}
                {query && (
                  <button
                    type="button"
                    onClick={() => { setQuery(''); const input = inputRef.current; if(input) input.focus(); }}
                    className="w-11 h-11 flex items-center justify-center text-text-muted hov:text-text rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                    aria-label="Clear search query"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Cancel search"
                  className="sm:hidden min-w-11 min-h-11 px-2 flex items-center justify-center text-sm font-semibold text-accent-text ml-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  Cancel
                </button>
                <div className="hidden sm:flex items-center justify-center w-10 h-10">
                  <kbd className="px-2 py-1 bg-bg border border-border rounded text-xs font-mono font-bold text-text-4 uppercase">Esc</kbd>
                </div>
              </div>

              {/* Results Area */}
              <div className="flex-1 overflow-y-auto overscroll-contain bg-mat-base sm:bg-transparent">
                {isSystemAction ? (
                  <div id="search-results-list" className="py-2" role="listbox">
                    {systemActions.map((action, index) => (
                      <button
                        key={action.id}
                        id={`search-result-${index}`}
                        type="button"
                        onClick={() => handleSystemAction(action.id)}
                        role="option"
                        aria-selected={index === focusedIndex}
                        className={cn(
                          "w-full flex items-center gap-4 p-3 md:p-4 text-left transition-all duration-75 min-h-14 border-l-4 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                          index === focusedIndex 
                            ? "bg-surface border-primary shadow-sm" 
                            : "bg-transparent border-transparent hov:bg-surface/50"
                        )}
                      >
                        <div className={cn(
                          "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-150",
                          index === focusedIndex ? "bg-primary text-white shadow-sm" : "bg-primary/10 text-accent-text"
                        )}>
                          <span className="text-xl" aria-hidden="true">⚡</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="text-sm md:text-base font-bold text-text truncate">
                            {action.name}
                          </span>
                        </div>
                      </button>
                    ))}
                    {systemActions.length === 0 && (
                      <div className="p-8 text-center text-text-4">No system actions found.</div>
                    )}
                  </div>
                ) : (
                  <SearchResults
                    results={results}
                    query={query}
                    focusedIndex={focusedIndex}
                    onSelect={handleSelect}
                    recentQueries={recentQueries}
                    onSelectRecent={setQuery}
                    onRemoveRecent={removeRecentQuery}
                    onClearRecent={clearRecentQueries}
                    popularTools={popularTools}
                    favoriteTools={favoriteTools}
                  />
                )}
              </div>

              {/* Screen-reader result count announcement */}
              <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
                {query.trim()
                  ? isSystemAction
                    ? `${systemActions.length} ${systemActions.length === 1 ? "action" : "actions"} found`
                    : `${results.length} ${results.length === 1 ? "tool" : "tools"} found`
                  : ""}
              </div>

              {/* Footer Hints (Desktop only) */}
              <div className="hidden sm:flex flex-shrink-0 items-center justify-center h-10 border-t border-mat-border bg-mat-surface/30 gap-4 text-xs font-medium text-text-3">
                 <span className="flex items-center gap-1.5"><kbd className="px-1.5 py-0.5 bg-mat-base border border-mat-border rounded font-mono">↑↓</kbd> Navigate</span>
                 <span className="flex items-center gap-1.5"><kbd className="px-1.5 py-0.5 bg-mat-base border border-mat-border rounded font-mono">↵</kbd> Open</span>
                 <span className="flex items-center gap-1.5"><kbd className="px-1.5 py-0.5 bg-mat-base border border-mat-border rounded font-mono">F</kbd> Focus Mode</span>
                 <span className="flex items-center gap-1.5"><kbd className="px-1.5 py-0.5 bg-mat-base border border-mat-border rounded font-mono">Esc</kbd> Close</span>
              </div>
            </m.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
