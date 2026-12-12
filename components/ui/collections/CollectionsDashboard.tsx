"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { useCollectionStore, ToolCollection } from "@/src/store/useCollectionStore";
import { ALL_TOOLS, ToolEntry } from "@/src/tool-registry";
import { ToolCard } from "@/components/ToolCard";
import { 
  FolderHeart, Pin, PinOff, Plus, Trash2, Edit, 
  ArrowUp, ArrowDown, Download, Upload, Search, 
  ChevronDown, ChevronUp, FolderOpen, X 
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { blobManager } from "@/src/lib/blob-manager";
import { useFavoriteStore } from "@/src/store/useFavoriteStore";
import { cn } from "@/src/lib/utils";
import { useFocusTrap } from "@/src/lib/a11y/useFocusTrap";

const PRESET_COLORS = [
  "#1D4ED8", // Cobalt Blue
  "#BE123C", // Rose
  "#D97706", // Amber
  "#059669", // Emerald
  "#0284C7", // Sky
  "#0D9488", // Teal
  "#64748B", // Slate
];

const PRESET_EMOJIS = ["💻", "🖼", "📊", "🔒", "🛠", "📈", "🎓", "🏢", "🎨", "📅", "🚀", "📦"];

export function CollectionsDashboard() {
  const { 
    collections, 
    createCollection, 
    deleteCollection, 
    updateCollection,
    togglePinCollection,
    reorderCollections,
    importCollections
  } = useCollectionStore(useShallow(s => ({
    collections: s.collections,
    createCollection: s.createCollection,
    deleteCollection: s.deleteCollection,
    updateCollection: s.updateCollection,
    togglePinCollection: s.togglePinCollection,
    reorderCollections: s.reorderCollections,
    importCollections: s.importCollections
  })));

  const favorites = useFavoriteStore(state => state.favorites);
  const { toast } = useToast();

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const modalRef = React.useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, showCreateModal);

  useEffect(() => {
    if (!showCreateModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowCreateModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showCreateModal]);

  // Form State
  const [colName, setColName] = useState("");
  const [colDesc, setColDesc] = useState("");
  const [colIcon, setColIcon] = useState("📦");
  const [colColor, setColColor] = useState("#1D4ED8");
  const [selectedToolIds, setSelectedToolIds] = useState<string[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [toolSearchQuery, setToolSearchQuery] = useState("");

  // Search filter for collections
  const filteredCollections = useMemo(() => {
    return collections.filter(c => 
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.description.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [collections, searchQuery]);

  const filteredToolsForModal = useMemo(() => {
    if (!toolSearchQuery.trim()) return ALL_TOOLS;
    const q = toolSearchQuery.toLowerCase();
    return ALL_TOOLS.filter(t => 
      t.name.toLowerCase().includes(q) || 
      t.desc.toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q)
    );
  }, [toolSearchQuery]);

  const handleOpenCreate = () => {
    setColName("");
    setColDesc("");
    setColIcon("📦");
    setColColor("#1D4ED8");
    setSelectedToolIds([]);
    setEditId(null);
    setToolSearchQuery("");
    setShowCreateModal(true);
  };

  const handleOpenEdit = (col: ToolCollection, e: React.MouseEvent) => {
    e.stopPropagation();
    setColName(col.name);
    setColDesc(col.description);
    setColIcon(col.icon);
    setColColor(col.color);
    setSelectedToolIds(col.toolIds);
    setEditId(col.id);
    setToolSearchQuery("");
    setShowCreateModal(true);
  };

  const handleSave = () => {
    if (!colName.trim()) {
      toast("Name is required", "error");
      return;
    }

    if (editId) {
      updateCollection(editId, {
        name: colName,
        description: colDesc,
        icon: colIcon,
        color: colColor,
        toolIds: selectedToolIds
      });
      toast("Collection updated successfully", "success");
    } else {
      createCollection({
        name: colName,
        description: colDesc,
        icon: colIcon,
        color: colColor,
        toolIds: selectedToolIds
      });
      toast("Collection created successfully", "success");
    }

    setShowCreateModal(false);
  };

  const handleToggleToolSelection = (id: string) => {
    setSelectedToolIds(prev => 
      prev.includes(id) ? prev.filter(tid => tid !== id) : [...prev, id]
    );
  };

  const handleMove = (index: number, direction: "up" | "down", e: React.MouseEvent) => {
    e.stopPropagation();
    const newOrder = [...collections.map(c => c.id)];
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    
    if (targetIdx >= 0 && targetIdx < newOrder.length) {
      const temp = newOrder[index]!;
      newOrder[index] = newOrder[targetIdx]!;
      newOrder[targetIdx] = temp;
      reorderCollections(newOrder);
    }
  };

  const handleExport = (e: React.MouseEvent) => {
    e.stopPropagation();
    const dataStr = JSON.stringify(collections, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    blobManager.download(blob, "karuvilab-collections.json");
    toast("Collections exported successfully", "success");
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (typeof result === "string") {
        const success = importCollections(result);
        if (success) {
          toast("Collections imported successfully", "success");
        } else {
          toast("Invalid collections backup file", "error");
        }
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* ── Dashboard Toolbar ── */}
      <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between bg-surface border border-border p-4 rounded-2xl">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search custom collections"
            placeholder="Search custom collections..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full min-h-11 h-11 pl-10 pr-4 py-2 bg-bg-input border border-border hov:border-border-strong focus:border-border-focus focus:ring-2 focus:ring-border-focus/20 rounded-btn text-sm text-text placeholder:text-text-muted focus:outline-none transition-colors"
          />
        </div>
        
        <div className="flex flex-wrap items-center gap-2">
          {/* Export */}
          <button
            type="button"
            onClick={handleExport}
            className="min-h-11 px-4 py-2 bg-surface-elevated border border-border-strong hov:bg-hover text-text rounded-btn text-[13px] font-medium inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Export</span>
          </button>
          
          {/* Import */}
          <label className="min-h-11 px-4 py-2 bg-surface-elevated border border-border-strong hov:bg-hover text-text rounded-btn text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-border-focus">
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Import</span>
            <input
              type="file"
              accept=".json"
              onChange={handleImport}
              className="sr-only"
            />
          </label>

          {/* Create */}
          <button
            type="button"
            onClick={handleOpenCreate}
            className="min-h-11 px-4 py-2 bg-primary hov:bg-primary-hover text-white rounded-btn text-[13px] font-medium inline-flex items-center gap-2 transition-colors active:scale-98 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Create</span>
          </button>
        </div>
      </div>

      {/* ── Collections List ── */}
      <div className="space-y-4">
        {filteredCollections.length === 0 ? (
          <div className="text-center py-16 bg-surface border border-dashed border-border rounded-3xl flex flex-col items-center gap-3">
            <FolderOpen className="w-10 h-10 text-text-muted" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-text">No collections found</p>
              <p className="text-[13px] text-text-muted mt-1">Create your first group to bundle your tools.</p>
            </div>
          </div>
        ) : (
          filteredCollections.map((col, idx) => {
            const isExpanded = expandedId === col.id;
            const matchedTools = ALL_TOOLS.filter(t => col.toolIds.includes(t.id));

            return (
              <div 
                key={col.id}
                className={cn(
                  "border border-border rounded-2xl overflow-hidden bg-surface hov:bg-surface-elevated/50 transition-colors",
                  col.isPinned && "border-primary/40"
                )}
              >
                {/* Collection Summary Header */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-4 gap-4">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={`collection-body-${col.id}`}
                    onClick={() => setExpandedId(isExpanded ? null : col.id)}
                    className="flex items-center gap-4 min-w-0 flex-1 text-left rounded-xl p-1 -m-1 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <div 
                      className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0"
                      style={{ backgroundColor: `${col.color}15`, border: `1px solid ${col.color}30` }}
                      aria-hidden="true"
                    >
                      {col.icon}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-text text-base tracking-tight flex items-center gap-2">
                        <span className="truncate">{col.name}</span>
                        {col.isPinned && <Pin className="w-3.5 h-3.5 text-accent-text fill-current shrink-0" aria-label="Pinned" />}
                      </h3>
                      <p className="text-[13px] text-text-muted mt-0.5 truncate max-w-md">{col.description}</p>
                    </div>
                  </button>

                  <div className="flex items-center justify-between sm:justify-end gap-2 border-t sm:border-t-0 pt-3 sm:pt-0 border-border">
                    {/* Stats */}
                    <span className="text-[13px] font-medium text-text-2 bg-surface-elevated border border-border px-3 py-1 rounded-full shrink-0">
                      {col.toolIds.length} {col.toolIds.length === 1 ? "tool" : "tools"}
                    </span>

                    {/* Toolbar */}
                    <div className="flex items-center gap-1">
                      {/* Reorder */}
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label={`Move ${col.name} up`}
                        onClick={(e) => handleMove(idx, "up", e)}
                        className="min-w-11 min-h-11 flex items-center justify-center text-text-muted hov:text-text disabled:opacity-30 rounded-lg hov:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === collections.length - 1}
                        aria-label={`Move ${col.name} down`}
                        onClick={(e) => handleMove(idx, "down", e)}
                        className="min-w-11 min-h-11 flex items-center justify-center text-text-muted hov:text-text disabled:opacity-30 rounded-lg hov:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" aria-hidden="true" />
                      </button>

                      {/* Pin */}
                      <button
                        type="button"
                        aria-label={col.isPinned ? `Unpin ${col.name}` : `Pin ${col.name}`}
                        onClick={(e) => { e.stopPropagation(); togglePinCollection(col.id); }}
                        className="min-w-11 min-h-11 flex items-center justify-center text-text-muted hov:text-accent-text rounded-lg hov:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                      >
                        {col.isPinned ? <PinOff className="w-4 h-4" aria-hidden="true" /> : <Pin className="w-4 h-4" aria-hidden="true" />}
                      </button>

                      {/* Edit */}
                      <button
                        type="button"
                        aria-label={`Edit ${col.name}`}
                        onClick={(e) => handleOpenEdit(col, e)}
                        className="min-w-11 min-h-11 flex items-center justify-center text-text-muted hov:text-text rounded-lg hov:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                      >
                        <Edit className="w-4 h-4" aria-hidden="true" />
                      </button>

                      {/* Delete */}
                      <button
                        type="button"
                        aria-label={`Delete ${col.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window['confirm']("Are you sure you want to delete this collection?")) {
                            deleteCollection(col.id);
                            toast("Collection deleted", "info");
                          }
                        }}
                        className="min-w-11 min-h-11 flex items-center justify-center text-text-muted hov:text-danger rounded-lg hov:bg-danger/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>

                      {/* Expand toggle */}
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={`collection-body-${col.id}`}
                        aria-label={isExpanded ? `Collapse ${col.name}` : `Expand ${col.name}`}
                        onClick={() => setExpandedId(isExpanded ? null : col.id)}
                        className="min-w-11 min-h-11 flex items-center justify-center text-text-muted hov:text-text rounded-lg hov:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expanded Tools View */}
                {isExpanded && (
                  <div id={`collection-body-${col.id}`} className="border-t border-border bg-bg/40 p-4">
                    {matchedTools.length === 0 ? (
                      <div className="text-center py-8 text-[13px] text-text-muted">
                        No tools in this collection yet. Edit the collection to add tools.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                        {matchedTools.map(tool => (
                          <ToolCard key={tool.id} tool={tool} compact />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ── Create / Edit Modal ── */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-modal bg-black/40 flex items-center justify-center p-4"
          onClick={() => setShowCreateModal(false)}
        >
          <div 
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-label={editId ? "Edit collection" : "Create collection"}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-surface border border-border rounded-3xl overflow-hidden shadow-xl flex flex-col max-h-[90vh]"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-accent-text">
                  <FolderHeart className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-text tracking-tight">
                    {editId ? "Edit collection" : "Create collection"}
                  </h3>
                  <p className="text-[13px] text-text-muted mt-0.5">Bundle your workspace</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowCreateModal(false)}
                className="min-w-11 min-h-11 flex items-center justify-center text-text-muted hov:text-text hov:bg-surface-elevated rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Form Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="collection-name-input" className="block text-[13px] font-medium text-text-2">Collection name</label>
                  <input
                    id="collection-name-input"
                    type="text"
                    placeholder="E.g., Dev utilities"
                    value={colName}
                    onChange={e => setColName(e.target.value)}
                    className="w-full min-h-11 px-3 py-2 bg-bg-input border border-border focus:border-border-focus focus:ring-2 focus:ring-border-focus/20 rounded-xl text-sm text-text placeholder:text-text-muted focus:outline-none transition-colors"
                  />
                </div>
                
                <div className="space-y-1.5">
                  <label htmlFor="collection-desc-input" className="block text-[13px] font-medium text-text-2">Description</label>
                  <input
                    id="collection-desc-input"
                    type="text"
                    placeholder="Short description..."
                    value={colDesc}
                    onChange={e => setColDesc(e.target.value)}
                    className="w-full min-h-11 px-3 py-2 bg-bg-input border border-border focus:border-border-focus focus:ring-2 focus:ring-border-focus/20 rounded-xl text-sm text-text placeholder:text-text-muted focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Icon & Color presetter */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <span className="block text-[13px] font-medium text-text-2">Choose color</span>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_COLORS.map(color => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Select color ${color}`}
                        aria-pressed={colColor === color}
                        onClick={() => setColColor(color)}
                        className={cn(
                          "min-w-11 min-h-11 w-11 h-11 rounded-lg border-2 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                          colColor === color ? "border-text scale-105" : "border-transparent opacity-75 hov:opacity-100"
                        )}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-[13px] font-medium text-text-2">Choose emoji</span>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_EMOJIS.map(emoji => (
                      <button
                        key={emoji}
                        type="button"
                        aria-label={`Select icon ${emoji}`}
                        aria-pressed={colIcon === emoji}
                        onClick={() => setColIcon(emoji)}
                        className={cn(
                          "min-w-11 min-h-11 w-11 h-11 rounded-lg border text-base flex items-center justify-center transition-all bg-surface-elevated shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                          colIcon === emoji ? "border-text scale-105" : "border-border opacity-75 hov:opacity-100"
                        )}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Tools selector list */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label htmlFor="collection-tool-search" className="text-[13px] font-medium text-text-2">
                    Select tools ({selectedToolIds.length})
                  </label>
                  {selectedToolIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedToolIds([])}
                      className="min-h-11 px-2 text-[13px] font-medium text-accent-text hov:underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-sm cursor-pointer"
                    >
                      Clear selection
                    </button>
                  )}
                </div>

                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" aria-hidden="true" />
                  <input
                    id="collection-tool-search"
                    type="text"
                    placeholder="Search tools to add..."
                    value={toolSearchQuery}
                    onChange={e => setToolSearchQuery(e.target.value)}
                    className="w-full min-h-11 pl-9 pr-3 py-2 bg-bg-input border border-border focus:border-border-focus focus:ring-2 focus:ring-border-focus/20 rounded-xl text-[13px] text-text placeholder:text-text-muted focus:outline-none transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto p-2 bg-bg rounded-2xl border border-border custom-scrollbar">
                  {filteredToolsForModal.map(tool => {
                    const isSelected = selectedToolIds.includes(tool.id);
                    return (
                      <label
                        key={tool.id}
                        className={cn(
                          "min-h-11 flex items-center gap-2.5 p-2.5 bg-surface hov:bg-surface-elevated border rounded-xl cursor-pointer select-none transition-colors active:scale-98",
                          isSelected ? "border-primary bg-primary/5" : "border-border"
                        )}
                        title={tool.name}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleToolSelection(tool.id)}
                          className="rounded accent-primary focus-visible:ring-2 focus-visible:ring-border-focus"
                        />
                        <span className="text-[13px] font-medium text-text truncate">{tool.name}</span>
                      </label>
                    );
                  })}
                  {filteredToolsForModal.length === 0 && (
                    <div className="col-span-full py-8 text-center text-[13px] text-text-muted">
                      No tools found matching &quot;{toolSearchQuery}&quot;
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-surface border-t border-border flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="min-h-11 px-4 py-2 bg-surface-elevated border border-border-strong hov:bg-hover text-text rounded-btn text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="min-h-11 px-5 py-2 bg-primary hov:bg-primary-hover text-white rounded-btn text-sm font-medium active:scale-98 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
