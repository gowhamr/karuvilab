"use client";

import React, { useState, useEffect, useRef } from "react";
import { Save, FolderOpen, Trash2, CircleCheckBig as CheckCircle2 } from "lucide-react";
import { useEmiStore } from "@/src/features/emi-calculator/store";
import { formatCurrency } from "@/src/features/calculators/emi";
import { useShallow } from "zustand/react/shallow";
import { useToast } from "@/components/ui/Toast";
import { EmptyState } from "@/components/system/EmptyState";

export function SaveLoadScenarios() {
  const { 
    savedScenarios, 
    fetchSavedScenarios, 
    saveScenario, 
    loadScenario, 
    deleteScenario 
  } = useEmiStore(useShallow(state => ({
    savedScenarios: state.savedScenarios,
    fetchSavedScenarios: state.fetchSavedScenarios,
    saveScenario: state.saveScenario,
    loadScenario: state.loadScenario,
    deleteScenario: state.deleteScenario
  })));
  
  const [newName, setNewName] = useState("");
  const [showSaved, setShowSaved] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'done'>('idle');
  const resetStatusTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { toast } = useToast();

  useEffect(() => {
    fetchSavedScenarios();
    return () => {
      if (resetStatusTimerRef.current) clearTimeout(resetStatusTimerRef.current);
    };
  }, [fetchSavedScenarios]);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSaveStatus('saving');
    try {
      await saveScenario(trimmed);
      setSaveStatus('done');
      setNewName("");
      setShowSaved(true);
      toast(`Saved "${trimmed}" locally`);
      if (resetStatusTimerRef.current) clearTimeout(resetStatusTimerRef.current);
      resetStatusTimerRef.current = setTimeout(() => setSaveStatus('idle'), 2000);
    } catch {
      setSaveStatus('idle');
      toast("Failed to save scenario locally.", "error");
    }
  };

  const handleLoad = async (id: string, name: string) => {
    try {
      await loadScenario(id);
      toast(`Loaded "${name}"`);
    } catch {
      toast("Failed to load scenario.", "error");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    try {
      await deleteScenario(id);
      setConfirmDeleteId(null);
      toast(`Deleted "${name}"`);
    } catch {
      toast("Failed to delete scenario.", "error");
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSave}
        className="flex flex-col gap-3 bg-elevated/50 border border-border/80 p-4 sm:p-5 rounded-2xl"
      >
        <div className="space-y-0.5">
          <label htmlFor="emi-scenario-name" className="text-xs font-bold uppercase tracking-wider text-text block">
            Save this Calculation
          </label>
          <p className="text-xs text-text-muted">Persist this scenario locally for quick comparison.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="emi-scenario-name"
            type="text"
            placeholder="e.g., Dream Home 20Y"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="flex-1 min-h-11 px-3.5 py-2 bg-surface border border-border rounded-xl focus-visible:ring-2 focus-visible:ring-border-focus focus:border-blue outline-none text-xs font-semibold text-text placeholder:text-text-muted"
          />
          <button
            type="submit"
            disabled={!newName.trim() || saveStatus !== 'idle'}
            className="min-h-11 px-5 py-2 bg-blue text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 hover:bg-blue/90 active:scale-98 transition-transform duration-150 motion-reduce:transition-none motion-reduce:transform-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            aria-label="Save Scenario"
          >
            {saveStatus === 'done' ? <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Save className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{saveStatus === 'saving' ? "Saving..." : saveStatus === 'done' ? "Saved" : "Save"}</span>
          </button>
        </div>
      </form>

      <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
        <button 
          type="button"
          aria-expanded={showSaved}
          aria-controls="emi-saved-scenarios-list"
          onClick={() => setShowSaved(!showSaved)}
          className="w-full min-h-11 px-4 py-3 flex items-center justify-between hover:bg-elevated transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus"
        >
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-blue" aria-hidden="true" />
            <span className="text-xs font-bold uppercase tracking-wider text-text tabular-nums">
              My Saved Scenarios ({savedScenarios.length})
            </span>
          </div>
          <span className="text-xs text-text-muted font-semibold">{showSaved ? "Hide" : "Show"}</span>
        </button>

        {showSaved && (
          <div id="emi-saved-scenarios-list" className="border-t border-border divide-y divide-border/60 max-h-72 overflow-y-auto">
            {savedScenarios.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={<FolderOpen className="w-6 h-6" aria-hidden="true" />}
                  title="No Saved Scenarios Yet"
                  description="Name and save your current loan inputs above to access or reload them anytime."
                  className="p-6 border-none bg-transparent"
                />
              </div>
            ) : (
              savedScenarios.map((s) => (
                <div key={s.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 hover:bg-elevated/60 transition-colors">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <p className="text-xs font-bold text-text truncate" title={s.name}>{s.name}</p>
                    <p className="text-xs font-medium text-text-muted tabular-nums">
                      {formatCurrency(s.config.loanAmount)} @ {s.config.interestRate}% ({s.config.tenureMonths} Mo)
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoad(s.id, s.name)}
                      className="min-h-11 px-3.5 py-2 bg-elevated border border-border rounded-lg text-xs font-bold uppercase tracking-wider text-text hover:border-blue hover:text-blue transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      Load
                    </button>
                    {confirmDeleteId === s.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDelete(s.id, s.name)}
                          className="min-h-11 px-3 py-2 rounded-lg bg-error text-white text-xs font-bold uppercase tracking-wider hover:bg-error/90 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-11 px-2.5 py-2 rounded-lg bg-elevated border border-border text-xs font-semibold text-text-muted hover:text-text transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(s.id)}
                        aria-label={`Delete scenario ${s.name}`}
                        title="Delete Scenario"
                        className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-muted hover:text-error hover:bg-error/10 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
