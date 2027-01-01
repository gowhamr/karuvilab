"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { ALL_TOOLS, CATEGORIES, TOOL_COUNT, ToolEntry, isNewTool, matchesToolCategory } from "@/src/tool-registry";
import { ToolCard } from "@/components/ToolCard";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { ToolIcon } from "@/components/ui/Icons";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useFavoriteStore } from "@/src/store/useFavoriteStore";
import { useSearchStore } from "@/src/store/useSearchStore";
import { Grid, List, Search, ArrowUpDown } from "lucide-react";
import { cn } from "@/src/lib/utils";

type SortOption = "alphabetical" | "popular" | "newest" | "favorites";
type ViewMode = "grid" | "list";

export default function AllToolsClient() {
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<SortOption>("popular");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);

  const rawFavorites = useFavoriteStore(state => state.favorites);
  const favorites = useMemo(() => (hydrated ? rawFavorites : []), [hydrated, rawFavorites]);
  const rawPopularMap = useSearchStore(state => state.popularTools);
  const popularMap = useMemo(() => (hydrated ? rawPopularMap : {}), [hydrated, rawPopularMap]);

  // Filter tools based on category & search query
  const filteredTools = useMemo(() => {
    return (ALL_TOOLS as ToolEntry[]).filter(tool => {
      const matchesCategory = activeCategory === "all" || matchesToolCategory(tool, activeCategory);
      const matchesSearch = 
        tool.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tool.desc.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tool.keywords.some(k => k.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, searchQuery]);

  // Sort tools
  const sortedTools = useMemo(() => {
    const list = [...filteredTools];
    if (sortBy === "alphabetical") {
      return list.sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === "newest") {
      return list.sort((a, b) => {
        const dateA = a.lastAdded ? new Date(a.lastAdded).getTime() : 0;
        const dateB = b.lastAdded ? new Date(b.lastAdded).getTime() : 0;
        return dateB - dateA;
      });
    }
    if (sortBy === "favorites") {
      return list.sort((a, b) => {
        const isFavA = favorites.includes(a.id) ? 1 : 0;
        const isFavB = favorites.includes(b.id) ? 1 : 0;
        return isFavB - isFavA;
      });
    }
    // "popular" sort: local visit counts + curated starter flag + favorites
    return list.sort((a, b) => {
      const visitsA = popularMap[a.id] ?? 0;
      const visitsB = popularMap[b.id] ?? 0;
      const scoreA = visitsA * 3 + (a.popular ? 2 : 0) + (favorites.includes(a.id) ? 1 : 0);
      const scoreB = visitsB * 3 + (b.popular ? 2 : 0) + (favorites.includes(b.id) ? 1 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.name.localeCompare(b.name);
    });
  }, [filteredTools, sortBy, favorites, popularMap]);

  // Group tools based on active category
  const groupedTools = useMemo(() => {
    const groups: { title: string; tools: ToolEntry[] }[] = [];
    
    if (activeCategory === "all") {
      CATEGORIES.forEach(cat => {
        const toolsInCat = sortedTools.filter(t => t.category === cat.id);
        if (toolsInCat.length > 0) {
          groups.push({ title: cat.label, tools: toolsInCat });
        }
      });
      // Handle any tools that somehow don't match known categories
      const unknownTools = sortedTools.filter(t => !CATEGORIES.some(c => c.id === t.category));
      if (unknownTools.length > 0) {
        groups.push({ title: "Other", tools: unknownTools });
      }
    } else {
      const subCatMap: Record<string, ToolEntry[]> = {};
      sortedTools.forEach(tool => {
        const sub = tool.subCategory || 'Other';
        if (!subCatMap[sub]) subCatMap[sub] = [];
        subCatMap[sub].push(tool);
      });
      
      Object.keys(subCatMap).sort().forEach(sub => {
        const toolsForSub = subCatMap[sub];
        if (toolsForSub) {
          groups.push({ title: sub, tools: toolsForSub });
        }
      });
    }
    return groups;
  }, [sortedTools, activeCategory]);

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 pt-6 pb-20 md:pb-12 space-y-8">
      {/* ── Header ── */}
      <div className="space-y-4">
        <Breadcrumbs title="All browser tools" />
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-text">All browser tools</h1>
        <p className="text-text-2 text-base max-w-3xl leading-relaxed">
          {TOOL_COUNT} utilities for files, PDFs, images, code, and math. Core tools run locally in your browser without an account; network tools state when they connect.
        </p>
      </div>

      {/* ── Toolbar / Controls ── */}
      <Card variant="default" padding="sm" className="flex flex-col md:flex-row gap-4 items-center justify-between">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" aria-hidden="true" />
          <input
            id="all-tools-search"
            type="search"
            placeholder="Search all tools..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search all tools"
            className="w-full min-h-11 h-11 pl-10 pr-4 py-2 bg-bg-input border border-border rounded-input text-sm text-text placeholder:text-text-muted outline-none focus:border-border-focus focus:ring-2 focus:ring-border-focus/20 transition-colors"
          />
        </div>

        {/* Sort & View Mode */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto justify-between md:justify-end">
          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
            <ArrowUpDown className="w-4 h-4 text-text-muted shrink-0" aria-hidden="true" />
            <select
              aria-label="Sort tools"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-w-0 w-full sm:w-auto min-h-11 h-11 bg-bg-input border border-border rounded-btn px-2.5 sm:px-3 py-2 text-sm font-medium text-text outline-none focus:border-border-focus focus:ring-2 focus:ring-border-focus/20 cursor-pointer"
            >
              <option value="popular">Popular first</option>
              <option value="newest">Newest added</option>
              <option value="alphabetical">Alphabetical</option>
              <option value="favorites">Favorites pinned</option>
            </select>
          </div>

          <div className="flex items-center border border-border rounded-btn overflow-hidden bg-surface-elevated min-h-11 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Switch to grid view"
              aria-pressed={viewMode === "grid"}
              className={cn(
                "min-w-11 min-h-11 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                viewMode === "grid" ? "bg-primary text-white" : "text-text-muted hov:text-text hov:bg-surface"
              )}
            >
              <Grid className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="Switch to list view"
              aria-pressed={viewMode === "list"}
              className={cn(
                "min-w-11 min-h-11 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                viewMode === "list" ? "bg-primary text-white" : "text-text-muted hov:text-text hov:bg-surface"
              )}
            >
              <List className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </Card>

      {/* ── Category Filters ── */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 -mx-4 px-4 no-scrollbar">
        <Button
          variant={activeCategory === "all" ? "primary" : "secondary"}
          size="sm"
          className="rounded-full shrink-0"
          onClick={() => setActiveCategory("all")}
        >
          All categories
        </Button>
        {CATEGORIES.map((cat) => (
          <Button
            key={cat.id}
            variant={activeCategory === cat.id ? "primary" : "secondary"}
            size="sm"
            className="rounded-full shrink-0"
            onClick={() => setActiveCategory(cat.id)}
          >
            {cat.label}
          </Button>
        ))}
      </div>

      {/* ── Main Grid / List ── */}
      {sortedTools.length === 0 ? (
        <Card variant="default" padding="lg" className="text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-primary/10 text-accent-text flex items-center justify-center mx-auto">
            <Search className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-text">No tools match your criteria</h2>
          <p className="text-sm text-text-muted max-w-sm mx-auto">
            Try resetting your search query or choosing a different category.
          </p>
        </Card>
      ) : (
        <div className="space-y-12">
          {groupedTools.map(group => (
            <section key={group.title} className="space-y-6">
              <h2 className="text-xl font-semibold tracking-tight text-text flex items-center gap-3">
                <span className="w-6 h-px bg-border-strong" aria-hidden="true" />
                {group.title}
              </h2>
              {viewMode === "grid" ? (
                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4 min-w-0 max-w-full">
                  {group.tools.map(tool => (
                    <ToolCard key={tool.id} tool={tool} compact hideCategory={activeCategory !== "all"} />
                  ))}
                </div>
              ) : (
                <div className="space-y-2 max-w-4xl">
                  {group.tools.map(tool => (
                    <Link
                      key={tool.id}
                      href={tool.href}
                      className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Card variant="interactive" padding="sm" className="flex items-center justify-between gap-4 mb-2 group min-h-14">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text group-hov:scale-105 transition-transform shrink-0">
                            <ToolIcon toolId={tool.id} category={tool.category} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-medium text-text group-hov:text-accent-text transition-colors truncate">
                                {tool.name}
                              </h3>
                              {isNewTool(tool) && (
                                <Badge variant="primary" size="sm">
                                  New
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-text-2 truncate max-w-xl hidden sm:block">
                              {tool.desc}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {activeCategory === "all" && (
                            <Badge variant="neutral" size="sm">
                              {CATEGORIES.find(c => c.id === tool.category)?.label ?? tool.category}
                            </Badge>
                          )}
                          {!tool.requiresNetwork && (
                            <Badge variant="success" size="sm" className="hidden sm:inline-flex">
                              Offline
                            </Badge>
                          )}
                        </div>
                      </Card>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
