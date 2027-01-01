'use client';

import Link from 'next/link';
import { ALL_TOOLS, CategoryEntry, recordRecentTool } from '@/src/tool-registry';
import { useSearchStore } from '@/src/store/useSearchStore';
import { Check, ArrowRight, ChevronDown, ChevronRight, FileText, Share2 } from 'lucide-react';
import { ToolIcon } from '@/components/ui/Icons';
import { ErrorBoundary } from './ErrorBoundary';
import { FavoriteButton } from './FavoriteButton';
import { Breadcrumbs } from './Breadcrumbs';
import { ToolMoreMenu } from './ToolMoreMenu';
import { ToolInfoSection } from './ToolInfoSection';
import { ProgressOverlay, ProgressToast } from '@/components/ui/Progress';
import { cn } from '@/src/lib/utils';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { FocusModeWrapper } from './FocusModeWrapper';
import { ProgressProvider } from '@/src/contexts/ProgressContext';

import { useWorkflowIntegration } from '@/src/lib/workflow-hook';

import { useIntelligenceStore } from '@/src/store/useIntelligenceStore';
import { useSessionStore } from '@/src/store/useSessionStore';

import { ToolCard } from '@/components/ToolCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { toast } from 'sonner';
import { sanitizeHtml } from '@/src/lib/security';
import { copyToClipboard } from '@/src/lib/clipboard';

function stripHtmlAndTruncate(html: string | undefined, maxLength: number = 80): string {
  if (!html) return '';
  const text = html.replace(/<[^>]*>?/gm, '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

export interface ClientToolShellProps {
  title: string;
  description?: string | undefined;
  category?: CategoryEntry | undefined;
  children: React.ReactNode;
  toolId?: string | undefined;
  visibleExamples?: number;
  content: {
    detailedDescription?: string | undefined;
    howTo?: string[] | undefined;
    faq?: { question: string; answer: string }[] | undefined;
    useCases?: string[] | undefined;
    examples?: { label?: string; input: string; output: string; description?: string }[] | undefined;
    commonErrors?: { error: string; fix: string }[] | undefined;
    alternatives?: string[] | undefined;
    relatedTools?: string[] | undefined;
  };
  parsedContent?: {
    detailedDescription: string;
    howTo: string[];
    faq: { question: string; answer: string }[];
  };
  fullWidth?: boolean | undefined;
  workspaceSize?: 'standard' | 'wide' | 'full' | undefined;
}

function UseCasesList({ useCases, visibleExamples = 2 }: { useCases: string[], visibleExamples?: number }) {
  const [expanded, setExpanded] = useState(false);
  const showMoreButton = useCases.length > visibleExamples;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {useCases.map((uc, i) => (
          <div 
            key={i} 
            className={cn(
              "items-start gap-3 p-4 bg-surface-elevated border border-border rounded-2xl",
              !expanded && i >= visibleExamples ? "hidden" : "flex"
            )}
          >
            <Check className="w-5 h-5 text-success shrink-0" />
            <span className="text-text-2 text-sm">{uc}</span>
          </div>
        ))}
      </div>
      {showMoreButton && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="min-h-11 inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-accent-text hov:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-md cursor-pointer"
        >
          <span>{expanded ? "Show less" : "Show more"}</span>
          <ChevronDown className={cn("w-4 h-4 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function FAQList({ faq }: { faq: { question: string, answer: string }[] }) {
  const [expanded, setExpanded] = useState(false);
  const visibleCount = 3;
  const showMoreButton = faq.length > visibleCount;

  return (
    <div className="space-y-4">
      <div className="space-y-4">
        {faq.map((item, i) => (
          <div 
            key={i} 
            className={cn(
              "p-6 bg-surface-elevated border border-border rounded-2xl space-y-3",
              !expanded && i >= visibleCount ? "hidden" : "block"
            )}
          >
            <h3 className="font-semibold text-base text-text tracking-tight">{item.question}</h3>
            <div 
              className="text-text-2 text-sm leading-relaxed prose prose-sm prose-slate dark:prose-invert max-w-none"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.answer) }}
            />
          </div>
        ))}
      </div>
      {showMoreButton && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="min-h-11 inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-accent-text hov:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-md cursor-pointer"
        >
          <span>{expanded ? "Show fewer FAQs" : "Show all FAQs"}</span>
          <ChevronDown className={cn("w-4 h-4 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function ClientToolShell({ title, description, category, children, toolId, content, parsedContent, fullWidth, workspaceSize, visibleExamples = 2 }: ClientToolShellProps) {
  const currentTool = ALL_TOOLS.find(t => t.id === toolId || t.name === title);
  const finalToolId = toolId || currentTool?.id || '';
  useWorkflowIntegration(finalToolId);

  const recordTransition = useIntelligenceStore(s => s.recordTransition);
  
  useEffect(() => {
    if (finalToolId) {
      recordTransition(finalToolId);
    }
  }, [finalToolId, recordTransition]);



  const childrenArray = useMemo(() => React.Children.toArray(children), [children]);
  const toolElement = childrenArray.length > 0 ? childrenArray[0] : children;
  const educationalElements = childrenArray.length > 1 ? childrenArray.slice(1) : null;

  const [isEmbed, setIsEmbed] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const embed = params.get("embed") === "true";
      Promise.resolve().then(() => {
        setIsEmbed(embed);
      });
      if (!embed && finalToolId) {
        recordRecentTool(finalToolId);
        useSearchStore.getState().incrementToolVisit(finalToolId);
      }
    }
  }, [finalToolId]);

  const storageKey = `kv-accordion-state-${finalToolId}`;
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(storageKey);
      if (stored) {
        Promise.resolve().then(() => {
          setOpenSectionId(stored);
        });
      }
    } catch (e) {}
  }, [storageKey]);

  const handleSectionToggle = (id: string, isOpen: boolean) => {
    const newId = isOpen ? id : null;
    setOpenSectionId(newId);
    try {
      if (newId) {
        sessionStorage.setItem(storageKey, newId);
      } else {
        sessionStorage.removeItem(storageKey);
      }
    } catch (e) {}
  };

  const fallbackParsedContent = useMemo(() => ({
    detailedDescription: '',
    howTo: [],
    faq: []
  }), []);

  const finalParsedContent = parsedContent || fallbackParsedContent;

  const [activeTab, setActiveTab] = useState<'tool' | 'related'>('tool');

  const related = useMemo(() => {
    const curatedIds = [
      ...(content?.relatedTools ?? []),
      ...(currentTool?.related ?? []),
    ];
    const uniqueCurated = [...new Set(curatedIds)]
      .filter((id) => id && id !== finalToolId)
      .map((id) => ALL_TOOLS.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    if (uniqueCurated.length >= 3) {
      return uniqueCurated.slice(0, 12);
    }
    const existingIds = new Set(uniqueCurated.map((t) => t.id));
    const categoryFallback = category?.id
      ? ALL_TOOLS.filter((t) => t.category === category.id && t.id !== finalToolId && !existingIds.has(t.id))
      : [];
    return [...uniqueCurated, ...categoryFallback].slice(0, 12);
  }, [content?.relatedTools, currentTool?.related, category, finalToolId]);

  const relatedIds = useMemo(() => {
    return related.map(t => t.id);
  }, [related]);

  const handleRetryTool = useCallback(() => {
    if (finalToolId) {
      useSessionStore.getState().clearState(finalToolId);
    }
  }, [finalToolId]);

  const handleShare = useCallback(async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `KV - ${title}`,
          url: window.location.href,
        });
      } else {
        throw new Error("Share API not available");
      }
    } catch {
      const ok = await copyToClipboard(window.location.href);
      if (ok) {
        toast.success("Link copied to clipboard");
      } else {
        toast.error("Copy link from your browser address bar");
      }
    }
  }, [title]);

  const getSuggestions = useIntelligenceStore(s => s.getSuggestions);
  const suggestionIds = useMemo(() => getSuggestions(finalToolId), [finalToolId, getSuggestions]);
  // Filter out the current tool and any explicitly related tools, so we only show ML discovered workflows.
  const suggestions = useMemo(() => 
    ALL_TOOLS.filter(t => suggestionIds.includes(t.id) && t.id !== finalToolId && !relatedIds.includes(t.id))
  , [suggestionIds, finalToolId, relatedIds]);

  const isWideWorkspace = workspaceSize === 'wide' || (!workspaceSize && category && ['developer', 'pdf', 'image', 'media', 'productivity', 'security'].includes(category.id));

  const containerWidthClass = isEmbed
    ? "w-full max-w-none px-2 py-4"
    : (fullWidth || workspaceSize === 'full')
      ? "w-full max-w-none px-4 md:px-8"
      : isWideWorkspace
        ? "max-w-screen-2xl px-4 md:px-8"
        : "max-w-7xl px-4 md:px-8";

  return (
    <div 
      className={cn(
        containerWidthClass,
        "mx-auto space-y-5 sm:space-y-10 lg:space-y-12",
        !isEmbed && "pb-24"
      )}
    >
      {!isEmbed && (
        <header className="space-y-2.5 sm:space-y-4 relative z-above">
          <Breadcrumbs category={category} title={title} />
          
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 border-b border-border pb-4 sm:pb-6 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4 min-w-0">
              <div className="hidden sm:flex w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 items-center justify-center text-accent-text shrink-0">
                <ToolIcon toolId={finalToolId} category={category?.id} className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex sm:hidden w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 items-center justify-center text-accent-text shrink-0">
                    <ToolIcon toolId={finalToolId} category={category?.id} className="w-4.5 h-4.5" />
                  </div>
                  <h1 className="text-xl sm:text-2xl md:text-3xl font-semibold tracking-tight leading-tight text-text min-w-0">
                    {title}
                  </h1>
                </div>
                <div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap">
                  {category && (
                    <Link
                      href={category.href}
                      className="inline-flex items-center min-h-11 sm:min-h-0 -my-1.5 sm:my-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <Badge variant="primary" size="sm" className="hov:bg-primary/20 transition-colors">
                        {category.label}
                      </Badge>
                    </Link>
                  )}
                  {currentTool && (
                    <Badge
                      variant={
                        currentTool.requiresNetwork || ["password-generator", "html-viewer", "qa-workbench"].includes(currentTool.id)
                          ? "warning"
                          : "success"
                      }
                      size="sm"
                    >
                      {currentTool.requiresNetwork
                        ? "Uses network"
                        : ["password-generator", "html-viewer", "qa-workbench"].includes(currentTool.id)
                          ? "Local + optional network"
                          : "Runs locally"}
                    </Badge>
                  )}
                  {currentTool?.difficulty && (
                    <Badge 
                      variant={
                        currentTool.difficulty === 'beginner' ? 'success' :
                        currentTool.difficulty === 'intermediate' ? 'warning' : 'danger'
                      } 
                      size="sm"
                      className="capitalize"
                    >
                      {currentTool.difficulty}
                    </Badge>
                  )}
                </div>
                {description && (
                  <p className="text-sm text-text-2 max-w-2xl leading-relaxed">
                    {description}
                  </p>
                )}
                {(currentTool?.version || currentTool?.lastVerified) && (
                  <div className="flex flex-wrap items-center gap-3 pt-0.5 sm:pt-1.5 text-[13px] text-text-muted font-mono">
                    {currentTool.version && (
                      <span className="flex items-center gap-1">
                        <span className="opacity-70">v</span>{currentTool.version}
                      </span>
                    )}
                    {currentTool.version && currentTool.lastVerified && <span className="opacity-40">•</span>}
                    {currentTool.lastVerified && (
                      <span className="flex items-center gap-1">
                        <span className="opacity-70">Verified:</span> {currentTool.lastVerified}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleShare}
                className="px-3.5 flex items-center gap-1.5"
                aria-label="Share this tool"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                <span>Share</span>
              </Button>
              {currentTool && <FavoriteButton toolId={currentTool.id} />}
              <ToolMoreMenu toolId={finalToolId} toolName={title} />
            </div>
          </div>
        </header>
      )}

      {!isEmbed && related.length > 0 && (
        <div className="flex border-b border-border gap-6" role="tablist" aria-label="Tool views">
          <button
            type="button"
            onClick={() => setActiveTab('tool')}
            className={cn(
              "min-w-11 min-h-11 pb-3 pt-2 px-3 text-sm border-b-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-xs relative cursor-pointer",
              activeTab === 'tool'
                ? "border-primary text-text font-semibold"
                : "border-transparent text-text-muted font-medium hov:text-text"
            )}
            role="tab"
            aria-selected={activeTab === 'tool'}
            aria-controls="tabpanel-tool"
            id="tab-tool"
          >
            Tool
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('related')}
            className={cn(
              "min-w-11 min-h-11 pb-3 pt-2 px-3 text-sm border-b-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-xs relative cursor-pointer",
              activeTab === 'related'
                ? "border-primary text-text font-semibold"
                : "border-transparent text-text-muted font-medium hov:text-text"
            )}
            role="tab"
            aria-selected={activeTab === 'related'}
            aria-controls="tabpanel-related"
            id="tab-related"
          >
            Related tools ({related.length})
          </button>
        </div>
      )}

      <div className="space-y-10">
        {activeTab === 'tool' ? (
          <div role="tabpanel" id="tabpanel-tool" aria-labelledby="tab-tool">
            <section className="mb-12" aria-live="polite" aria-atomic="false">
              <ErrorBoundary onRetry={handleRetryTool}>
                <FocusModeWrapper toolId={finalToolId} toolName={title}>
                  <ProgressProvider>
                    <ProgressOverlay />
                    <ProgressToast />
                    {toolElement}
                  </ProgressProvider>
                </FocusModeWrapper>
              </ErrorBoundary>
            </section>

            {educationalElements}

            {!isEmbed && (
              <>
                {((finalParsedContent?.howTo && finalParsedContent.howTo.length > 0) || 
                  (content?.useCases && content.useCases.length > 0) || 
                  (finalParsedContent?.faq && finalParsedContent.faq.length > 0) || 
                  !!finalParsedContent?.detailedDescription) && (
                <div className="max-w-4xl mx-auto space-y-8">
                  <ToolInfoSection 
                    toolId={finalToolId} 
                    id="learn-more" 
                    title="Guide and documentation"
                    preview="Quick guide, tips, FAQ, deep dive, and documentation."
                    isOpen={openSectionId === 'learn-more'}
                    onToggle={(isOpen) => handleSectionToggle('learn-more', isOpen)}
                  >
                    <div className="space-y-10">
                      {finalParsedContent.howTo && finalParsedContent.howTo.length > 0 && (
                        <div className="space-y-4">
                          <h2 className="text-xl font-semibold text-text tracking-tight">How to use</h2>
                          <ol className="space-y-3">
                            {finalParsedContent.howTo.map((step, i) => (
                              <li key={i} className="flex gap-4 group">
                                <span className="flex-shrink-0 w-6 h-6 rounded-lg bg-primary/10 text-accent-text flex items-center justify-center text-[13px] font-medium">
                                  {i + 1}
                                </span>
                                <div 
                                  className="text-text-2 text-sm leading-snug pt-0.5 prose prose-sm prose-slate dark:prose-invert max-w-none"
                                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(step) }}
                                />
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {content?.useCases && content.useCases.length > 0 && (
                        <section>
                          <h2 className="text-lg font-semibold text-text tracking-tight mb-4">Tips and use cases</h2>
                          <UseCasesList useCases={content.useCases} visibleExamples={visibleExamples} />
                        </section>
                      )}

                      {finalParsedContent.faq && finalParsedContent.faq.length > 0 && (
                        <div className="space-y-4">
                          <h2 className="text-xl font-semibold text-text tracking-tight">Frequently asked questions</h2>
                          <FAQList faq={finalParsedContent.faq} />
                        </div>
                      )}

                      {finalParsedContent.detailedDescription && (
                        <div className="space-y-4">
                          <h2 className="text-xl font-semibold text-text tracking-tight">About this tool</h2>
                          <div 
                            className="prose prose-sm prose-slate dark:prose-invert max-w-none text-text-2 leading-relaxed prose-p:leading-relaxed prose-p:my-3 prose-headings:font-semibold prose-headings:text-text prose-a:text-accent-text hov:prose-a:underline prose-code:bg-surface-elevated prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-[13px]"
                            dangerouslySetInnerHTML={{ 
                              __html: sanitizeHtml(
                                finalParsedContent.detailedDescription
                                  .replace(/<p>\s*<em>\s*\*?End of Elite Learning Hub Content\.?\*?\s*<\/em>\s*<\/p>/gi, '')
                                  .replace(/<p>\s*\*?End of Elite Learning Hub Content\.?\*?\s*<\/p>/gi, '')
                                  .replace(/\*?End of Elite Learning Hub Content\.?\*?/gi, '')
                              ) 
                            }}
                          />
                        </div>
                      )}

                      {currentTool?.changelog && currentTool.changelog.length > 0 && (
                        <div className="space-y-4">
                          <h2 className="text-xl font-semibold text-text tracking-tight">Version history and changelog</h2>
                          <div className="space-y-4 border-l-2 border-border pl-4">
                            {currentTool.changelog.map((log, idx) => (
                              <div key={idx} className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-sm text-text">v{log.version}</span>
                                  <span className="text-[13px] text-text-muted">{log.date}</span>
                                </div>
                                <ul className="list-disc pl-4 space-y-1 text-sm text-text-2">
                                  {log.changes.map((change, cIdx) => (
                                    <li key={cIdx}>{change}</li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <section>
                        <h2 className="text-lg font-semibold text-text tracking-tight mb-4">Documentation and help</h2>
                        <div className="grid grid-cols-1 gap-4">
                          <Link href="/help" className="flex items-center gap-3 p-4 bg-surface-elevated border border-border rounded-xl hov:border-border-strong transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus">
                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4 text-accent-text group-hov:scale-110 transition-transform" aria-hidden="true" />
                            </div>
                            <div>
                              <h3 className="font-medium text-sm text-text">Documentation and help</h3>
                              <p className="text-[13px] text-text-muted">Read the full manual and troubleshooting guides</p>
                            </div>
                          </Link>
                        </div>
                      </section>
                    </div>
                  </ToolInfoSection>
                </div>
                )}

                {suggestions.length > 0 && (
                  <section className="pt-12 border-t border-border space-y-8">
                    <div className="flex items-center justify-between">
                      <h2 className="text-2xl font-semibold tracking-tight text-text flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-full bg-primary/10 text-accent-text flex items-center justify-center shrink-0">
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </span>
                        Suggested next steps
                      </h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {suggestions.map(tool => (
                        <Link
                          key={tool.id}
                          href={tool.href}
                          className="flex items-center gap-4 p-4 bg-surface-elevated border border-border shadow-sm rounded-2xl hov:border-border-strong hov:bg-surface transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                        >
                          <div className="w-10 h-10 rounded-xl bg-surface flex items-center justify-center shrink-0">
                            <ToolIcon toolId={tool.id} category={tool.category} className="w-5 h-5 text-accent-text" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-medium text-sm text-text truncate group-hov:text-accent-text transition-colors">{tool.name}</h3>
                            <p className="text-[13px] text-text-muted truncate">Based on your workflow</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        ) : (
          related.length > 0 && (
            <section className="space-y-6 pt-2" aria-live="polite" role="tabpanel" id="tabpanel-related" aria-labelledby="tab-related">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold tracking-tight text-text">Related tools in {category?.label}</h2>
                <Link
                  href={category?.href || "/all-tools/"}
                  className="min-h-11 inline-flex items-center gap-1 px-2 text-sm font-medium text-accent-text hov:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-md"
                >
                  <span>Browse all {category?.label || "tools"}</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
              <div className="flex gap-4 overflow-x-auto no-scrollbar pb-6 -mx-4 px-4 snap-x">
                {related.map(tool => (
                  <div key={tool.id} className="w-[280px] shrink-0 snap-start h-full">
                    <ToolCard tool={tool} compact />
                  </div>
                ))}
              </div>
            </section>
          )
        )}
      </div>
    </div>
  );
}
