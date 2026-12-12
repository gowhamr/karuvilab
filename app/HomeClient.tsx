"use client";

import { useMemo, useEffect, useState, memo, useCallback, useDeferredValue } from "react";
import Link from "next/link";
import { m, AnimatePresence, MotionConfig } from "framer-motion";
import { ALL_TOOLS, CATEGORIES, getRecentTools, ToolEntry } from "@/src/tool-registry";
import { ToolCard } from "@/components/ToolCard";
import { HomeHero } from "./HomeHero";
import { HomeDetectorPreview } from "@/components/ui/HomeDetectorPreview";
import { CategoryChips } from "@/components/ui/CategoryChips";
import dynamic from "next/dynamic";

const QuickActionsDashboard = dynamic(() => import("@/components/ui/QuickActionsDashboard").then(mod => mod.QuickActionsDashboard), { ssr: false, loading: () => <div className="h-64 rounded-card bg-surface border border-border" /> });
const CollectionsDashboard = dynamic(() => import("@/components/ui/collections/CollectionsDashboard").then(mod => mod.CollectionsDashboard), { ssr: false, loading: () => <div className="h-96 rounded-card bg-surface border border-border" /> });

import { useSearchStore } from "@/src/store/useSearchStore";
import { useFavoriteStore } from "@/src/store/useFavoriteStore";
import { useIntelligenceStore } from "@/src/store/useIntelligenceStore";
import { useAnalyticsStore } from "@/src/store/analyticsStore";
import { useI18n } from "@/src/lib/i18n/store";
import {
  LayoutGrid, TrendingUp, ChevronRight, Sparkles, SlidersHorizontal, FolderHeart,
  Heart, FilterX
} from "lucide-react";
import { cn } from "@/src/lib/utils";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { CATEGORY_ICONS } from "@/components/ui/Icons";

const CURATED_SUGGESTIONS = [
  "reaction-time",
  "color-match",
  "currency-converter",
  "gst-calculator",
  "qrcode"
];

export interface SmartCategory {
  id: string;
  label: string;
  emoji: string;
}

export const SMART_CATEGORIES: SmartCategory[] = [
  { id: "popular", label: "Popular", emoji: "🔥" },
  { id: "favorites", label: "Favorites", emoji: "⭐" },
  { id: "recent", label: "Recently Used", emoji: "🕒" },
  { id: "new", label: "New Releases", emoji: "🆕" },
  { id: "pdf", label: "PDF", emoji: "📄" },
  { id: "image", label: "Image", emoji: "🖼" },
  { id: "media", label: "Media", emoji: "🎬" },
  { id: "developer", label: "Developer", emoji: "💻" },
  { id: "security", label: "Security", emoji: "🔒" },
  { id: "finance", label: "Finance", emoji: "📈" },
  { id: "student", label: "Student", emoji: "🎓" },
  { id: "business", label: "Business", emoji: "🏢" },
  { id: "travel", label: "Travel", emoji: "🌍" },
  { id: "design", label: "Design", emoji: "🎨" },
  { id: "productivity", label: "Productivity", emoji: "📅" },
  { id: "offline-only", label: "Offline Only", emoji: "📦" },
  { id: "advanced", label: "Advanced", emoji: "⚙️" }
];

const matchesSmartCategory = (tool: ToolEntry, categoryId: string, favoriteIds: string[], recentToolIds: string[]): boolean => {
  switch (categoryId) {
    case "popular":
      return !!tool.popular;
    case "favorites":
      return favoriteIds.includes(tool.id);
    case "recent":
      return recentToolIds.includes(tool.id);
    case "new":
      return tool.status === "new" || (tool.lastAdded ? (Date.now() - new Date(tool.lastAdded).getTime() < 14 * 24 * 60 * 60 * 1000) : false);
    case "pdf":
      return tool.category === "pdf" || tool.keywords.includes("pdf");
    case "image":
      return tool.category === "image" || tool.keywords.includes("image") || tool.keywords.includes("png") || tool.keywords.includes("jpg");
    case "media":
      return tool.category === "media" || tool.category === "image";
    case "developer":
      return tool.category === "developer" || tool.keywords.includes("code") || tool.keywords.includes("json") || tool.keywords.includes("developer");
    case "security":
      return tool.category === "security" || tool.keywords.includes("encrypt") || tool.keywords.includes("hash") || tool.keywords.includes("password");
    case "finance":
      return tool.subCategory === "Financial" || tool.keywords.includes("finance") || tool.keywords.includes("interest") || tool.keywords.includes("tax");
    case "student":
      return ["standard-calculator", "scientific-calculator", "unit-converter", "grammar-checker", "markdown", "age-calculator"].includes(tool.id) || tool.category === "calculators";
    case "business":
      return ["gst-calculator", "invoice-generator", "salary-calculator", "qrcode"].includes(tool.id) || tool.keywords.includes("business");
    case "travel":
      return ["currency-converter", "world-clock", "unit-converter"].includes(tool.id) || tool.keywords.includes("travel");
    case "design":
      return ["gradient-generator", "box-shadow-generator", "glassmorphism-generator", "color-palette-extractor", "image-crop"].includes(tool.id) || tool.category === "image";
    case "productivity":
      return tool.category === "productivity" || tool.category === "utilities";
    case "offline-only":
      return tool.requiresNetwork !== true;
    case "advanced":
      return tool.difficulty === "advanced" || tool.category === "developer" || tool.category === "security";
    default:
      return tool.category === categoryId;
  }
};

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ElementType;
  badge?: string;
  href?: string;
  headingId?: string;
}

const SectionHeader = memo(function SectionHeader({
  title, subtitle, icon: Icon, badge, href, headingId,
}: SectionHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-4 mb-5 md:mb-6">
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text shrink-0">
            <Icon className="w-4 h-4" aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0">
          <h2 id={headingId} className="text-lg md:text-xl font-medium tracking-tight text-text flex items-center gap-2 flex-wrap">
            <span>{title}</span>
            {badge && (
              <Badge variant="primary" size="sm">
                {badge}
              </Badge>
            )}
          </h2>
          {subtitle && (
            <p className="text-sm text-text-2 mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {href && (
        <Link
          href={href}
          aria-label={`Explore all ${title}`}
          className="flex items-center gap-1 min-h-11 px-3 text-[13px] font-medium text-accent-text hov:text-text hov:bg-surface-elevated rounded-btn transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
        >
          <span>See all</span>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
});

// Module-level static precomputations for zero main-thread render overhead
const STATIC_CATEGORY_COUNTS: Record<string, number> = {};
ALL_TOOLS.forEach(tool => {
  STATIC_CATEGORY_COUNTS[tool.category] = (STATIC_CATEGORY_COUNTS[tool.category] || 0) + 1;
});
const STATIC_RECOMMENDED_TOOLS = ALL_TOOLS.filter(t => CURATED_SUGGESTIONS.includes(t.id));
const STATIC_POPULAR_DEFAULT = (ALL_TOOLS as ToolEntry[]).filter(t => t.popular).slice(0, 10);

export default function HomeClient() {
  const activeCategory   = useSearchStore(state => state.activeCategory);
  const setActiveCategory = useSearchStore(state => state.setActiveCategory);
  const isSidebarOpen     = useSearchStore(state => state.isSidebarOpen);

  const favoriteIds = useFavoriteStore(state => state.favorites);
  const [recentTools,  setRecentTools]  = useState<ToolEntry[]>([]);
  const [favoriteTools, setFavorites]  = useState<ToolEntry[]>([]);
  const [hydrated, setHydrated]        = useState(false);
  const t = useI18n(s => s.t);

  const recordView       = useAnalyticsStore(state => state.recordView);
  const recordEngagement = useAnalyticsStore(state => state.recordEngagement);

  const [activeTab, setActiveTab] = useState<"tools" | "collections">("tools");
  
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [showSmartFilters, setShowSmartFilters] = useState(false);

  useEffect(() => {
    setRecentTools(getRecentTools().slice(0, 10));
    setFavorites(ALL_TOOLS.filter(t => favoriteIds.includes(t.id)));
    setHydrated(true);
    recordView("homepage");
  }, [favoriteIds, recordView]);

  const popularToolsMap = useSearchStore(state => state.popularTools);
  const popularTools = useMemo(() => {
    const entries = Object.entries(popularToolsMap);
    if (entries.length === 0) return STATIC_POPULAR_DEFAULT;

    const usageBased = entries
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => ALL_TOOLS.find(t => t.id === id))
      .filter(Boolean) as ToolEntry[];

    if (usageBased.length < 4) return STATIC_POPULAR_DEFAULT;

    const merged = new Set<ToolEntry>();
    usageBased.forEach(t => merged.add(t));
    STATIC_POPULAR_DEFAULT.forEach(t => merged.add(t));
    return Array.from(merged).slice(0, 10);
  }, [popularToolsMap]);

  const deferredActiveCategory = useDeferredValue(activeCategory);
  const filteredTools = useMemo(() => {
    let list = ALL_TOOLS as ToolEntry[];
    
    if (deferredActiveCategory) {
      list = list.filter(t => t.category === deferredActiveCategory);
    }
    
    if (activeFilters.length > 0) {
      list = list.filter(tool => 
        activeFilters.every(filterId => 
          matchesSmartCategory(tool, filterId, favoriteIds, recentTools.map(r => r.id))
        )
      );
    }

    return list;
  }, [deferredActiveCategory, activeFilters, favoriteIds, recentTools]);

  const handleCategoryChange = useCallback((id: string | null) => {
    setActiveCategory(id);
    if (id) recordEngagement("homepage");
  }, [setActiveCategory, recordEngagement]);

  const toggleSmartFilter = useCallback((filterId: string) => {
    setActiveFilters(prev => 
      prev.includes(filterId) ? prev.filter(id => id !== filterId) : [...prev, filterId]
    );
  }, []);

  const handleClearFilters = useCallback(() => {
    handleCategoryChange(null);
    setActiveFilters([]);
  }, [handleCategoryChange]);

  const isFiltering = !!activeCategory || activeFilters.length > 0;

  const continueWorkingTool = useMemo(() => {
    return recentTools.length > 0 ? recentTools[0] : null;
  }, [recentTools]);

  const getSuggestions = useIntelligenceStore(s => s.getSuggestions);
  
  const suggestedTools = useMemo(() => {
    if (!continueWorkingTool) return [];
    const ids = getSuggestions(continueWorkingTool.id, 5);
    return ALL_TOOLS.filter(t => ids.includes(t.id));
  }, [continueWorkingTool, getSuggestions]);

  const categoryCounts = STATIC_CATEGORY_COUNTS;
  const recommendedTools = STATIC_RECOMMENDED_TOOLS;

  const isReturning = hydrated && (recentTools.length > 0 || favoriteTools.length > 0);

  const renderCategoriesSection = (isFirstTime = false) => {
    return (
      <section aria-labelledby="categories-heading" className="space-y-6">
        <SectionHeader
          title={isFirstTime ? "Browse by category" : "Popular categories"}
          subtitle="Find specialized toolsets for your tasks"
          icon={LayoutGrid}
          headingId="categories-heading"
        />
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
          {CATEGORIES.map(cat => {
            const IconComponent = CATEGORY_ICONS[cat.id] || Sparkles;
            const count = categoryCounts[cat.id] || 0;
            const isAiCategory = cat.id === 'image' || cat.id === 'pdf' || cat.id === 'media';
            
            return (
              <Link 
                key={cat.id} 
                href={cat.href} 
                className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg rounded-card min-h-11"
              >
                <Card 
                  variant="interactive" 
                  padding="md" 
                  className="h-full flex flex-col justify-between p-4 sm:p-5 min-h-[132px] sm:min-h-[144px] group"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text shrink-0">
                        <IconComponent className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isAiCategory && (
                          <Badge variant="primary" size="sm">
                            AI
                          </Badge>
                        )}
                        <Badge variant="neutral" size="sm">
                          {count} {count === 1 ? "tool" : "tools"}
                        </Badge>
                      </div>
                    </div>
                    <div>
                      <h3 className="text-base font-medium text-text group-hover:text-accent-text transition-colors">
                        {cat.label}
                      </h3>
                      <p className="text-sm text-text-2 mt-1 line-clamp-2 leading-relaxed">
                        {cat.description}
                      </p>
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    );
  };



  const renderPersonalSection = () => {
    if (hydrated && favoriteIds.length > 0) {
      return (
        <section aria-labelledby="personal-heading-fav" className="space-y-6">
          <SectionHeader
            title="Continue where you left off"
            subtitle="Your favorited tools for quick access"
            icon={Heart}
            headingId="personal-heading-fav"
            href="/favorites"
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
            {favoriteTools.slice(0, 10).map(tool => (
              <div key={tool.id} className="flex flex-col h-full">
                <ToolCard tool={tool} compact />
              </div>
            ))}
          </div>
        </section>
      );
    }
    return (
      <section aria-labelledby="personal-heading-rec" className="space-y-6">
        <SectionHeader
          title="Recommended for you"
          subtitle="Hand-picked local tools to get you started"
          icon={Sparkles}
          headingId="personal-heading-rec"
        />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
          {recommendedTools.map(tool => (
            <div key={tool.id} className="flex flex-col h-full">
              <ToolCard tool={tool} compact />
            </div>
          ))}
        </div>
      </section>
    );
  };



  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full space-y-0 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:pb-16">

        <HomeHero isReturning={isReturning} />

        {/* ── Sticky category chip bar ── */}
        <div
          className={cn(
            "sticky top-15 md:top-18 z-sidebar w-full py-2 bg-bg/95 backdrop-blur-sm border-b border-border transition-opacity",
            isSidebarOpen && "opacity-0 pointer-events-none md:opacity-100 md:pointer-events-auto"
          )}
        >
          <div className="max-w-7xl mx-auto px-4 md:px-8 flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <CategoryChips activeCategory={activeCategory} onCategoryChange={handleCategoryChange} />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowSmartFilters(!showSmartFilters)}
                aria-label="Toggle smart filters"
                aria-expanded={showSmartFilters}
                aria-controls="smart-filters-panel"
                className={cn(
                  "min-h-11 min-w-11 px-3 flex items-center justify-center gap-1.5 text-[13px] font-medium border rounded-btn transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                  activeFilters.length > 0
                    ? "border-primary text-accent-text bg-primary/10"
                    : "border-border-strong bg-surface text-text-2 hov:text-text hov:bg-surface-elevated"
                )}
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                {activeFilters.length > 0 && (
                  <span className="bg-primary text-white text-[13px] font-medium px-1.5 py-0.5 rounded-full leading-none">
                    {activeFilters.length}
                  </span>
                )}
              </button>

              {isFiltering && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  aria-label="Clear active filter"
                  title="Clear filters"
                  className="min-h-11 min-w-11 flex items-center justify-center text-accent-text hov:text-text hov:bg-surface-elevated rounded-btn transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus border border-border cursor-pointer"
                >
                  <FilterX className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── Smart Filters Panel ── */}
        <AnimatePresence>
          {showSmartFilters && (
            <m.div
              id="smart-filters-panel"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="w-full bg-surface border-b border-border overflow-hidden"
            >
              <div className="max-w-7xl mx-auto px-4 md:px-8 py-4 space-y-3">
                <p className="text-[13px] font-medium text-text-2">Smart categories &amp; filtering</p>
                <div className="flex flex-wrap gap-2">
                  {SMART_CATEGORIES.map(cat => {
                    const isSelected = activeFilters.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleSmartFilter(cat.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          "px-3.5 py-2 rounded-btn border text-[13px] font-medium transition-colors flex items-center gap-1.5 select-none active:scale-[0.985] min-h-11 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                          isSelected
                            ? "bg-primary border-primary text-white"
                            : "bg-bg border-border text-text-2 hov:text-text hov:border-border-strong"
                        )}
                      >
                        <span aria-hidden="true">{cat.emoji}</span>
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </m.div>
          )}
        </AnimatePresence>

        {/* ── Main Tab Navigation ── */}
        <div id="tools-tabs-nav" className="max-w-7xl mx-auto px-4 md:px-8 pt-4 flex items-end justify-between border-b border-border gap-x-2">
          <div role="tablist" aria-label="Home view sections" className="flex gap-2 md:gap-4 shrink">
            <button
              id="tab-browse"
              type="button"
              role="tab"
              aria-selected={activeTab === "tools"}
              aria-controls="tool-grid-panel"
              onClick={() => setActiveTab("tools")}
              className={cn(
                "pb-3 pt-2 text-sm font-medium transition-colors relative min-h-11 px-3 md:px-4 flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-t-lg shrink-0 cursor-pointer",
                activeTab === "tools" ? "text-text" : "text-text-muted hov:text-text"
              )}
            >
              <span>Browse tools</span>
              {activeTab === "tools" && (
                <m.div layoutId="tab-underline" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </button>
            
            <button
              id="tab-collections"
              type="button"
              role="tab"
              aria-selected={activeTab === "collections"}
              aria-controls="collections-panel"
              onClick={() => setActiveTab("collections")}
              className={cn(
                "pb-3 pt-2 text-sm font-medium transition-colors relative flex items-center justify-center gap-1.5 min-h-11 px-3 md:px-4 outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-t-lg shrink-0 cursor-pointer",
                activeTab === "collections" ? "text-text" : "text-text-muted hov:text-text"
              )}
            >
              <FolderHeart className="w-4 h-4 hidden xs:block" aria-hidden="true" />
              <span>Tool collections</span>
              {activeTab === "collections" && (
                <m.div layoutId="tab-underline" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </button>
          </div>
        </div>

        {activeTab === "tools" ? (
          <>
            {/* ── Main content ── */}
            <div
              id="tool-grid-panel"
              role="tabpanel"
              aria-labelledby="tab-browse"
              className="max-w-7xl mx-auto px-4 md:px-8 pt-6 md:pt-8 space-y-10 md:space-y-12"
            >
              <AnimatePresence mode="wait">

                {/* ── FILTERING STATE ── */}
                {isFiltering ? (
                  <m.section
                    key="category-results"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-6"
                    aria-live="polite"
                  >
                    <SectionHeader
                      title={activeCategory ? (CATEGORIES.find(c => c.id === activeCategory)?.label ?? "Tools") : "Smart search results"}
                      subtitle={`${filteredTools.length} tools match active filters`}
                      icon={LayoutGrid}
                    />
                    
                    {filteredTools.length === 0 ? (
                      <div className="text-center py-14 px-4 bg-surface border border-border rounded-card flex flex-col items-center gap-4">
                        <SlidersHorizontal className="w-8 h-8 text-text-muted" aria-hidden="true" />
                        <div>
                          <p className="text-base font-medium text-text">No tools match selected filter combination</p>
                          <p className="text-sm text-text-2 mt-1">Try clearing some of the active filters.</p>
                        </div>
                        <button
                          type="button"
                          onClick={handleClearFilters}
                          className="min-h-11 px-4 rounded-btn bg-primary text-white text-sm font-medium hov:bg-primary-hover active:scale-[0.985] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                        >
                          Clear all filters
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-12">
                        {Object.entries(
                          filteredTools.reduce((acc, tool) => {
                            const sub = tool.subCategory || 'Other';
                            if (!acc[sub]) acc[sub] = [];
                            acc[sub].push(tool);
                            return acc;
                          }, {} as Record<string, typeof filteredTools>)
                        ).map(([groupName, groupTools]) => (
                          <section
                            key={groupName}
                            className="space-y-5"
                          >
                            <h3 className="text-base font-medium text-text flex items-center gap-3">
                              <span className="w-6 h-px bg-border-strong" aria-hidden="true" />
                              <span>{groupName}</span>
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4 min-h-20 content-start">
                              {groupTools.map(tool => (
                                <div key={tool.id} className="flex flex-col h-full">
                                  <ToolCard tool={tool} compact hideCategory={activeCategory !== 'all'} />
                                </div>
                              ))}
                            </div>
                          </section>
                        ))}
                      </div>
                    )}
                  </m.section>
                ) : (
                  /* ── DEFAULT STATE ── */
                  <m.div
                    key="default-content"
                    initial={false}
                    animate={{ opacity: 1 }}
                    className="space-y-10 md:space-y-12"
                  >
                    {/* 1. QuickActionsDashboard (Returning only) */}
                    <AnimatePresence>
                      {hydrated && isReturning && (
                        <m.section
                          key="quick-actions"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          transition={{ duration: 0.22 }}
                        >
                          <QuickActionsDashboard 
                            continueTool={continueWorkingTool}
                            recentTools={recentTools}
                            favoriteTools={favoriteTools}
                            frequentlyUsedTools={popularTools}
                            suggestedTools={suggestedTools}
                          />
                        </m.section>
                      )}
                    </AnimatePresence>

                    {/* 2. Input detector & launcher */}
                    <HomeDetectorPreview />

                    {/* 3. Popular Categories */}
                    {renderCategoriesSection(!isReturning)}

                    {/* 4. Popular Tools */}
                    <section aria-labelledby="popular-heading">
                      <SectionHeader
                        title={t("common.popular")}
                        subtitle={isReturning ? "Most-used across all users" : "Most-used starter tools"}
                        icon={TrendingUp}
                        badge="Popular"
                        headingId="popular-heading"
                      />
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
                        {popularTools.map(tool => (
                          <div key={tool.id} className="flex flex-col h-full">
                            <ToolCard tool={tool} compact />
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* 5. Personal or Recommended Tools */}
                    {renderPersonalSection()}

                    {/* 6. Browse All Tools Band */}
                    <div className="rounded-card bg-surface-elevated border border-border p-6 md:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="flex items-start sm:items-center gap-4">
                        <div className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text shrink-0">
                          <LayoutGrid className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div>
                          <p className="font-medium tracking-tight text-text text-base md:text-lg leading-snug">
                            Browse 215 browser tools
                          </p>
                          <p className="text-sm text-text-2 mt-1 max-w-2xl">
                            Local-first execution for files, text, images, and code, with explicit disclosures where tools use the network.
                          </p>
                        </div>
                      </div>
                      <Link
                        href="/all-tools/"
                        className="inline-flex items-center justify-center font-medium tracking-tight transition-[transform,background-color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated rounded-btn min-h-11 h-11 px-5 text-sm gap-2 bg-primary text-white hov:bg-primary-hover active:scale-[0.985] min-w-[160px] shrink-0"
                      >
                        Browse all tools
                      </Link>
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </>
        ) : (
          <div
            id="collections-panel"
            role="tabpanel"
            aria-labelledby="tab-collections"
            className="max-w-7xl mx-auto px-4 md:px-8 pt-6 md:pt-8"
          >
            <CollectionsDashboard />
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
