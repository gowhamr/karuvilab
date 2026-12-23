'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { FileText, Copy, RefreshCw, Download, Layers, Text as TextIcon, AlignLeft } from 'lucide-react';
import { m } from 'framer-motion';
import { cn } from '@/src/lib/utils';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';
import { ToolResultArea } from '@/components/ui/ToolResultArea';
import { useObjectUrlManager } from '@/src/lib/hooks';

type LoremUnit = 'words' | 'sentences' | 'paragraphs';
type LoremVariant = 'classic' | 'cicero' | 'random' | 'hipster' | 'tech';

interface LoremOptions {
  unit: LoremUnit;
  count: number;
  variant: LoremVariant;
  startWithLorem: boolean;
  includeHTML: boolean;
  minSentences: number;
  maxSentences: number;
}

const LOREM_WORDS = [
  'lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit', 'sed', 'do', 'eiusmod', 'tempor',
  'incididunt', 'ut', 'labore', 'et', 'dolore', 'magna', 'aliqua', 'enim', 'ad', 'minim', 'veniam', 'quis',
  'nostrud', 'exercitation', 'ullamco', 'laboris', 'nisi', 'aliquip', 'ex', 'ea', 'commodo', 'consequat', 'duis',
  'aute', 'irure', 'in', 'reprehenderit', 'voluptate', 'velit', 'esse', 'cillum', 'fugiat', 'nulla', 'pariatur',
  'excepteur', 'sint', 'occaecat', 'cupidatat', 'non', 'proident', 'sunt', 'culpa', 'qui', 'officia', 'deserunt',
  'mollit', 'anim', 'id', 'est', 'laborum'
];

const TECH_WORDS = [
  'api', 'async', 'boolean', 'cache', 'callback', 'class', 'cloud', 'commit', 'component', 'config', 'const', 'cors',
  'data', 'debug', 'deploy', 'docker', 'endpoint', 'error', 'event', 'fetch', 'function', 'git', 'hook', 'http',
  'index', 'interface', 'json', 'kernel', 'lambda', 'lint', 'middleware', 'module', 'network', 'node', 'object',
  'package', 'pipeline', 'query', 'react', 'redux', 'repository', 'request', 'response', 'router', 'schema',
  'server', 'state', 'stream', 'syntax', 'token', 'type', 'variable', 'webhook', 'worker', 'yield'
];

const HIPSTER_WORDS = [
  'artisan', 'authentic', 'beard', 'brooklyn', 'chia', 'craft', 'distillery', 'ethical', 'fixie', 'flannel',
  'gastropub', 'gluten', 'hashtag', 'helvetica', 'hoodie', 'irony', 'kombucha', 'locavore', 'lumbersexual',
  'meditation', 'microdosing', 'mustache', 'organic', 'paleo', 'plaid', 'quinoa', 'retro', 'sartorial', 'scenester',
  'shabby', 'sriracha', 'stumptown', 'synth', 'tattoo', 'taxidermy', 'tofu', 'typewriter', 'vegan', 'viral',
  'wayfarers', 'williamsburg', 'yolo'
];

const LOREM_START = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit';

function getRandomWord(variant: LoremVariant): string {
  let pool = LOREM_WORDS;
  if (variant === 'tech') pool = TECH_WORDS;
  if (variant === 'hipster') pool = HIPSTER_WORDS;
  
  if (variant === 'random') {
    const all = [...LOREM_WORDS, ...TECH_WORDS, ...HIPSTER_WORDS];
    return all[Math.floor(Math.random() * all.length)]!;
  }
  
  return pool[Math.floor(Math.random() * pool.length)]!;
}

function generateWords(count: number, variant: LoremVariant): string {
  const words = [];
  for (let i = 0; i < count; i++) {
    words.push(getRandomWord(variant));
  }
  return words.join(' ');
}

function generateSentences(count: number, variant: LoremVariant, startWithLorem: boolean = false): string {
  const sentences = [];
  for (let i = 0; i < count; i++) {
    if (i === 0 && startWithLorem) {
      sentences.push(LOREM_START + '.');
      continue;
    }
    const wordCount = Math.floor(Math.random() * 10) + 5; // 5 to 15 words
    let sentence = generateWords(wordCount, variant);
    sentence = sentence.charAt(0).toUpperCase() + sentence.slice(1) + '.';
    sentences.push(sentence);
  }
  return sentences.join(' ');
}

function generateParagraphs(options: LoremOptions): string {
  const paragraphs = [];
  const minS = Math.min(options.minSentences, options.maxSentences);
  const maxS = Math.max(options.minSentences, options.maxSentences);
  for (let i = 0; i < options.count; i++) {
    const sentenceCount = Math.floor(Math.random() * (maxS - minS + 1)) + minS;
    const p = generateSentences(sentenceCount, options.variant, i === 0 && options.startWithLorem);
    paragraphs.push(options.includeHTML ? `<p>${p}</p>` : p);
  }
  return paragraphs.join('\n\n');
}

function generateLorem(options: LoremOptions): string {
  if (options.unit === 'words') {
    let w = generateWords(options.count, options.variant);
    if (options.startWithLorem) w = LOREM_START.split(' ').slice(0, options.count).join(' ') + (options.count > 8 ? ' ' + generateWords(options.count - 8, options.variant) : '');
    return options.includeHTML ? `<p>${w}</p>` : w;
  }
  if (options.unit === 'sentences') {
    const s = generateSentences(options.count, options.variant, options.startWithLorem);
    return options.includeHTML ? `<p>${s}</p>` : s;
  }
  return generateParagraphs(options);
}

export default function LoremIpsumClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const [options, setOptions] = useState<LoremOptions>({
    unit: 'paragraphs',
    count: 3,
    variant: 'classic',
    startWithLorem: true,
    includeHTML: false,
    minSentences: 4,
    maxSentences: 8,
  });
  const [output, setOutput] = useState<string>('');
  const [seed, setSeed] = useState<number>(0);

  useEffect(() => {
    setOutput(generateLorem(options));
  }, [options, seed]);

  const handleDownload = useCallback(() => {
    const blob = new Blob([output], { type: 'text/plain' });
    const url = createUrl(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lorem-ipsum.txt';
    a.click();
    setTimeout(() => revokeUrl(url), 1000);
  }, [output, createUrl, revokeUrl]);

  const trimmedOutput = output.trim();
  const wordCount = trimmedOutput ? trimmedOutput.split(/\s+/).length : 0;
  const sentenceCount = trimmedOutput ? output.split(/[.!?]+/).filter(s => s.trim().length > 0).length : 0;
  const paragraphCount = trimmedOutput ? output.split(/\n\n+/).filter(p => p.trim().length > 0).length : 0;

  const optionsPanel = (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-black uppercase tracking-wider text-primary flex items-center gap-3">
          <FileText className="w-4 h-4" aria-hidden="true" />
          Lorem Ipsum Generator
        </h2>
        <button
          type="button"
          onClick={() => setSeed(s => s + 1)}
          className="flex items-center gap-2 px-4 py-2 min-h-11 bg-primary/10 text-primary hover:bg-primary/20 rounded-xl font-bold text-xs uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          title="Regenerate"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Regenerate
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-6">
          <div className="space-y-3">
            <span className="block text-xs font-bold uppercase tracking-wider text-text-muted">Unit</span>
            <div className="flex bg-bg border border-border rounded-xl p-1" role="group" aria-label="Generation unit">
              {(['words', 'sentences', 'paragraphs'] as LoremUnit[]).map(u => (
                <button
                  key={u}
                  type="button"
                  aria-pressed={options.unit === u}
                  onClick={() => setOptions(prev => ({ ...prev, unit: u }))}
                  className={cn(
                    "flex-1 py-2 min-h-11 rounded-lg text-xs font-bold transition-all capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                    options.unit === u ? "bg-surface text-text shadow-sm" : "text-text-muted hover:text-text"
                  )}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <label htmlFor="lorem-count-number" className="block text-xs font-bold uppercase tracking-wider text-text-muted">Count</label>
            <div className="flex items-center gap-4">
              <input
                type="range"
                aria-label="Unit count slider"
                min={1}
                max={100}
                value={options.count}
                onChange={(e) => setOptions(prev => ({ ...prev, count: Math.max(1, Math.min(100, Number(e.target.value))) }))}
                className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-primary"
              />
              <input
                id="lorem-count-number"
                type="number"
                min={1}
                max={100}
                value={options.count || ''}
                onChange={(e) => setOptions(prev => ({ ...prev, count: Math.max(1, Math.min(100, Number(e.target.value) || 1)) }))}
                className="w-20 min-h-11 bg-bg border border-border rounded-xl p-2 text-center text-sm font-bold tabular-nums text-text focus:ring-2 focus:ring-border-focus outline-none"
              />
            </div>
          </div>

          <div className="space-y-3">
            <span className="block text-xs font-bold uppercase tracking-wider text-text-muted">Variant</span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Text variant">
              {(['classic', 'tech', 'hipster', 'random'] as LoremVariant[]).map(v => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={options.variant === v}
                  onClick={() => setOptions(prev => ({ ...prev, variant: v }))}
                  className={cn(
                    "px-4 py-2.5 min-h-11 rounded-xl text-xs font-bold transition-all capitalize border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                    options.variant === v ? "bg-primary/10 border-primary text-primary" : "bg-bg border-border text-text-muted hover:text-text hover:border-primary/50"
                  )}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="space-y-4 bg-bg border border-border rounded-2xl p-6">
            <label htmlFor="lorem-start-with" className="flex items-center gap-3 min-h-11 cursor-pointer group">
              <input
                id="lorem-start-with"
                type="checkbox"
                checked={options.startWithLorem}
                onChange={(e) => setOptions(prev => ({ ...prev, startWithLorem: e.target.checked }))}
                className="w-4 h-4 rounded text-primary focus:ring-border-focus border-border"
              />
              <span className="text-sm font-medium text-text-2 group-hover:text-text">Start with &ldquo;Lorem ipsum...&rdquo;</span>
            </label>

            <label htmlFor="lorem-include-html" className="flex items-center gap-3 min-h-11 cursor-pointer group">
              <input
                id="lorem-include-html"
                type="checkbox"
                checked={options.includeHTML}
                onChange={(e) => setOptions(prev => ({ ...prev, includeHTML: e.target.checked }))}
                className="w-4 h-4 rounded text-primary focus:ring-border-focus border-border"
              />
              <span className="text-sm font-medium text-text-2 group-hover:text-text">Include &lt;p&gt; tags</span>
            </label>
          </div>

          {options.unit === 'paragraphs' && (
            <div className="space-y-4">
              <span className="block text-xs font-bold uppercase tracking-wider text-text-muted">Sentences per Paragraph</span>
              <div className="flex items-center gap-4">
                <input
                  id="lorem-min-sentences"
                  aria-label="Minimum sentences per paragraph"
                  type="number"
                  min={1}
                  max={20}
                  value={options.minSentences || ''}
                  onChange={(e) => {
                    const nextMin = Math.max(1, Math.min(20, Number(e.target.value) || 1));
                    setOptions(prev => ({
                      ...prev,
                      minSentences: nextMin,
                      maxSentences: Math.max(nextMin, prev.maxSentences),
                    }));
                  }}
                  className="w-full min-h-11 bg-bg border border-border rounded-xl p-2 text-center text-sm font-bold tabular-nums text-text focus:ring-2 focus:ring-border-focus outline-none"
                  placeholder="Min"
                />
                <span className="text-text-muted font-bold">to</span>
                <input
                  id="lorem-max-sentences"
                  aria-label="Maximum sentences per paragraph"
                  type="number"
                  min={1}
                  max={20}
                  value={options.maxSentences || ''}
                  onChange={(e) => {
                    const nextMax = Math.max(1, Math.min(20, Number(e.target.value) || 1));
                    setOptions(prev => ({
                      ...prev,
                      maxSentences: nextMax,
                      minSentences: Math.min(prev.minSentences, nextMax),
                    }));
                  }}
                  className="w-full min-h-11 bg-bg border border-border rounded-xl p-2 text-center text-sm font-bold tabular-nums text-text focus:ring-2 focus:ring-border-focus outline-none"
                  placeholder="Max"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const infoPanel = (
    <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-bold uppercase tracking-wider text-text-muted bg-surface border border-border p-4 rounded-3xl tabular-nums">
      <span className="flex items-center gap-2"><Layers className="w-4 h-4 text-primary" aria-hidden="true" /> {paragraphCount} Paragraphs</span>
      <span className="flex items-center gap-2"><AlignLeft className="w-4 h-4 text-primary" aria-hidden="true" /> {sentenceCount} Sentences</span>
      <span className="flex items-center gap-2"><TextIcon className="w-4 h-4 text-primary" aria-hidden="true" /> {wordCount} Words</span>
    </div>
  );

  return (
    <ToolWorkspace
      layout="stacked"
      optionsPanel={optionsPanel}
      infoPanel={infoPanel}
      output={
        <ToolResultArea
          label="Generated Text"
          value={output}
          onDownload={handleDownload}
          downloadFilename="lorem-ipsum.txt"
          downloadMimeType="text/plain"
          contentClassName="h-96"
        />
      }
    />
  );
}
