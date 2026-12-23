import type { Metadata } from 'next';
import { ToolShell } from '@/components/ui/ToolShell';
import { ToolInfoSection } from '@/components/ui/ToolInfoSection';
import GrammarCheckerClientWrapper from '@/src/features/grammar-checker/GrammarCheckerClientWrapper';
import { generateToolMetadata } from '@/src/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  return generateToolMetadata("grammar-checker");
}

export default function Page() {
  return (
    <ToolShell toolId="grammar-checker" title="Grammar & Spell Checker">
      <GrammarCheckerClientWrapper />

      <div className="mt-16 space-y-6 max-w-4xl mx-auto w-full">
        <ToolInfoSection
          id="learn-grammar"
          title="How it Works: Natural Language Processing (NLP)"
          preview="Learn how algorithms check your grammar without reading your text like a human."
        >
          <div className="prose prose-sm md:prose-base dark:prose-invert max-w-none">
            <p>
              Traditional cloud grammar checkers send every keystroke to remote servers for analysis. That convenience comes with an obvious tradeoff when proofreading confidential emails, drafts, or code comments.
            </p>
            <h3>Client-Side Rule &amp; Dictionary Engine</h3>
            <p>
              This tool runs linguistic heuristics, dictionary spell checking, subject-verb agreement patterns, article rules, passive-voice detection, and Flesch-Kincaid readability scoring inside a dedicated browser Web Worker.
            </p>
            <p>
              Because execution stays local, your text never crosses the network and your personal dictionary words persist privately in IndexedDB. For deep contextual rewriting, dedicated tools like Grammarly or LanguageTool offer heavier server models; for fast, zero-upload proofreading, local rule-based checks give immediate privacy.
            </p>
          </div>
        </ToolInfoSection>
      </div>
    </ToolShell>
  );
}
