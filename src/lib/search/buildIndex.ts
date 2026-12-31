// src/lib/search/buildIndex.ts
import { ALL_TOOLS, ToolEntry } from '../../tool-registry';
import { expandSynonyms } from './synonyms';

export interface IndexedTool extends ToolEntry {
  searchTokens: string[];
  exactNameTokens: string[];
  nameLower: string;
  idLower: string;
  keywordsLower: string[];
}

// Stop words that provide no search value
const STOP_WORDS = new Set(["a", "an", "the", "in", "on", "at", "to", "for", "of", "and", "or", "how", "do", "i", "can", "is", "what", "with"]);

function tokenize(text: string): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(word => word.length > 0 && !STOP_WORDS.has(word));
}

let cachedIndex: IndexedTool[] | null = null;

export function buildSearchIndex(): IndexedTool[] {
  if (cachedIndex) return cachedIndex;

  cachedIndex = (ALL_TOOLS as ToolEntry[]).filter(t => t.status !== 'deprecated').map(tool => {
    // 1. Exact name tokens (highest priority)
    const exactNameTokens = tokenize(tool.name);

    // 2. Build full searchable token set
    const tokenSet = new Set<string>();
    
    // Add name and description
    exactNameTokens.forEach(t => tokenSet.add(t));
    tokenize(tool.desc).forEach(t => tokenSet.add(t));
    
    // Add keywords and expand both full multi-word phrases and individual tokens
    tool.keywords.forEach((keyword: string) => {
      const normalizedKw = keyword.toLowerCase().trim();
      expandSynonyms(normalizedKw).forEach(syn => {
        tokenize(syn).forEach(t => tokenSet.add(t));
      });
      tokenize(keyword).forEach(token => {
        tokenSet.add(token);
        expandSynonyms(token).forEach(syn => {
          tokenize(syn).forEach(t => tokenSet.add(t));
        });
      });
    });

    // Add category and id
    tokenSet.add(tool.category);
    tokenize(tool.id.replace(/-/g, " ")).forEach(t => tokenSet.add(t));

    return {
      ...tool,
      searchTokens: Array.from(tokenSet),
      exactNameTokens,
      nameLower: tool.name.toLowerCase(),
      idLower: tool.id.toLowerCase(),
      keywordsLower: tool.keywords.map((k: string) => k.toLowerCase()),
    };
  });

  return cachedIndex!;
}
