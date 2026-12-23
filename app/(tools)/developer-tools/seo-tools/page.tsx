import { Metadata } from 'next';
import { CATEGORIES } from '@/src/tool-registry';
import { ToolShell } from '@/components/ui/ToolShell';
import { generateToolMetadata } from '@/src/lib/seo';
import { LearningHub, LearningSection } from '@/src/components/els/LearningHub';
import { QuizWidget } from '@/src/components/els/QuizWidget';

import SeoToolsClientWrapper from './SeoToolsClientWrapper';

const toolId = 'seo-tools';
const cat = CATEGORIES.find(c => c.id === 'developer');

export const metadata: Metadata = generateToolMetadata(toolId);

export default function Page() {
  return (
    <ToolShell 
      title="SEO Tools"
      description="All-in-one browser SEO suite for meta tags, robots.txt, XML sitemaps, URL slugs, llms.txt, and SERP previews."
      category={cat}
      toolId={toolId}
    >
      <SeoToolsClientWrapper />

      <LearningHub title="Technical & On-Page SEO Architecture" description="How sitemaps, crawl directives, metadata tags, and readable slugs shape search and AI discovery.">
        <LearningSection type="architecture" title="Crawlability & Indexation Files">
          <p>Search bots fetch <code>/robots.txt</code> first to discover allowed crawl paths and XML sitemap URLs, then traverse structured <code>&lt;urlset&gt;</code> sitemaps and AI discovery files like <code>/llms.txt</code> cleanly.</p>
        </LearningSection>
        <LearningSection type="standards" title="Metadata & Social Previews">
          <p>Well-formed <code>&lt;title&gt;</code> tags, canonical links, Open Graph metadata, and clean hyphenated URL slugs communicate page context accurately across Google SERPs and messaging previews.</p>
        </LearningSection>
        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget
            questions={[
              {
                question: "Which file advises search engine bots which URL paths may be crawled before indexing?",
                options: [
                  "sitemap.xml",
                  "robots.txt",
                  "manifest.json",
                  "favicon.ico"
                ],
                correctIndex: 1,
                explanation: "Search crawlers request /robots.txt first to check Allow/Disallow directives and locate declared XML sitemaps."
              },
              {
                question: "Why should canonical URLs and sitemap entries match one consistent trailing-slash format?",
                options: [
                  "To avoid duplicate-URL split signals and redirect hops during crawling.",
                  "To disable HTTPS certificates.",
                  "To block Open Graph images.",
                  "To compress CSS files."
                ],
                correctIndex: 0,
                explanation: "Consistent trailing slashes align sitemaps, canonicals, and HTTP responses on a single canonical address."
              }
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
