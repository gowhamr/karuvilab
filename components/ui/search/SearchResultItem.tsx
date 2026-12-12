// components/ui/search/SearchResultItem.tsx
import React, { memo } from "react";
import { SearchResult } from "@/src/lib/search/searchEngine";
import { ToolIcon } from "@/components/ui/Icons";
import { cn } from "@/src/lib/utils";

interface SearchResultItemProps {
  result: SearchResult;
  index?: number;
  isFocused: boolean;
  onSelect: () => void;
  query: string;
}

export const SearchResultItem = memo(function SearchResultItem({
  result,
  index,
  isFocused,
  onSelect,
  query,
}: SearchResultItemProps) {
  const { tool } = result;

  // Simple highlighter function for exact query matches
  const highlightText = (text: string, highlight: string) => {
    if (!highlight.trim()) {
      return <span>{text}</span>;
    }
    const regex = new RegExp(`(${highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    
    return (
      <span>
        {parts.map((part, i) => 
          regex.test(part) ? (
            <mark key={i} className="bg-transparent text-brand-primary font-black">{part}</mark>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </span>
    );
  };

  return (
    <button
      type="button"
      id={index !== undefined ? `search-result-${index}` : undefined}
      onClick={onSelect}
      role="option"
      aria-selected={isFocused}
      aria-label={`${tool.name} (${tool.category})`}
      className={cn(
        "w-full flex items-center gap-4 p-3 md:p-4 text-left transition-colors duration-100 min-h-14 md:min-h-16 border-l-4 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
        isFocused 
          ? "bg-surface border-primary shadow-sm z-content" 
          : "bg-transparent border-transparent hov:bg-surface/50"
      )}
    >
      <div 
        aria-hidden="true"
        className={cn(
          "flex-shrink-0 w-10 h-10 md:w-11 md:h-11 rounded-xl flex items-center justify-center transition-colors duration-150",
          isFocused
            ? "bg-primary text-white shadow-sm"
            : "bg-primary/10 text-accent-text"
        )}
      >
        <ToolIcon category={tool.category} toolId={tool.id} className="w-5 h-5" />
      </div>
      
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <span className="text-sm md:text-base font-medium text-text truncate">
            {highlightText(tool.name, query)}
          </span>
          <span className={cn(
            "flex-shrink-0 text-[13px] font-medium capitalize transition-colors",
            isFocused ? "text-accent-text" : "text-text-muted"
          )}>
            {tool.category}
          </span>
        </div>
        <span className="text-[13px] md:text-sm text-text-2 truncate">
          {tool.desc}
        </span>
      </div>
    </button>
  );
});
