import React from 'react';
import { useCalculatorStore } from '../store';
import { Trash2, Pin, PinOff, X } from 'lucide-react';
import { m, AnimatePresence } from 'framer-motion';

export const HistoryPanel = () => {
  const history = useCalculatorStore(s => s.history);
  const deleteHistory = useCalculatorStore(s => s.deleteHistory);
  const pinHistory = useCalculatorStore(s => s.pinHistory);
  const loadHistory = useCalculatorStore(s => s.loadHistory);
  const clearHistory = useCalculatorStore(s => s.clearHistory);
  const toggleHistory = useCalculatorStore(s => s.toggleHistory);
  const historyOpen = useCalculatorStore(s => s.historyOpen);

  if (!historyOpen) return null;

  return (
    <m.div
      initial={{ x: 300, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 300, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className="absolute right-0 top-0 bottom-0 w-80 bg-elevated border-l border-border shadow-2xl z-above flex flex-col"
    >
      <div className="p-4 border-b border-border flex justify-between items-center bg-surface sticky top-0 z-content">
        <h3 className="font-bold text-text-2 tracking-widest text-xs uppercase">History</h3>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={clearHistory}
            className="min-h-11 min-w-11 flex items-center justify-center p-2 text-text-4 hover:text-error hover:bg-error/10 rounded-xl transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            title="Clear History"
            aria-label="Clear History"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={toggleHistory}
            className="min-h-11 min-w-11 flex items-center justify-center p-2 text-text-4 hover:text-text-2 hover:bg-elevated rounded-xl transition-colors md:hidden outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            aria-label="Close History"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {history.length === 0 ? (
          <div className="text-center text-text-4 mt-8 text-sm">No history yet.</div>
        ) : (
          <AnimatePresence>
            {history.map(item => (
              <m.div
                key={item.id}
                layout
                role="button"
                tabIndex={0}
                aria-label={`Load expression ${item.expression} equals ${item.result}`}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-surface rounded-xl p-3 border border-border group cursor-pointer hover:border-primary/50 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                onClick={() => loadHistory(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    loadHistory(item);
                  }
                }}
              >
                <div className="flex justify-between items-start mb-2">
                  <span className="text-xs text-text-4 tabular-nums">
                    {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); pinHistory(item.id); }}
                      aria-label={item.isPinned ? 'Unpin calculation' : 'Pin calculation'}
                      className={`p-1.5 rounded-md hover:bg-elevated outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer ${item.isPinned ? 'text-primary' : 'text-text-4'}`}
                    >
                      {item.isPinned ? <Pin className="w-3.5 h-3.5 fill-current" aria-hidden="true" /> : <PinOff className="w-3.5 h-3.5" aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); deleteHistory(item.id); }}
                      aria-label="Delete calculation from history"
                      className="p-1.5 rounded-md text-text-4 hover:text-error hover:bg-error/10 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="text-right text-text-3 text-sm font-mono truncate">{item.expression}</div>
                <div className="text-right text-text font-bold text-lg mt-1 tabular-nums">{item.result}</div>
              </m.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </m.div>
  );
};
