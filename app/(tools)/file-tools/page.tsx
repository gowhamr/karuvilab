import type { Metadata } from 'next';
import Link from 'next/link';
import { ALL_TOOLS } from '@/src/tool-registry';
import { ToolCard } from '@/components/ToolCard';

export const metadata: Metadata = {
  title: 'File Tools — ZIP Archives, Split & Join, File Diff',
  description:
    'Private, browser-native file utilities for creating and inspecting ZIP archives, SHA-256 chunked file splitting and joining, and side-by-side file comparison. Zero server uploads.',
  keywords: ['file tools', 'zip creator', 'zip extractor', 'file split join', 'file diff'],
  alternates: {
    canonical: '/file-tools/',
  },
};

export default function FileToolsCategory() {
  const tools = ALL_TOOLS.filter((t) => t.href.startsWith('/file-tools/'));

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 pt-6 pb-16 space-y-10">
      <nav aria-label="Breadcrumb" className="text-xs text-text-3 flex items-center gap-2">
        <Link href="/" className="hover:text-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-text font-medium" aria-current="page">File Tools</span>
      </nav>
      <div className="space-y-3">
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-text">File Tools</h1>
        <p className="text-text-2 text-base max-w-2xl leading-relaxed">
          Create and inspect ZIP archives with zip-slip and zip-bomb safeguards, split and rejoin large files with SHA-256 verification, and compare files locally in your browser.
        </p>
      </div>
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4 min-w-0 max-w-full">
        {tools.map((tool) => (
          <ToolCard key={tool.id} tool={tool} compact hideCategory />
        ))}
      </div>
    </div>
  );
}
