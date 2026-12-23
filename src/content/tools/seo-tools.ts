import { ToolContent } from '../../registry/types';

export const seoTools: ToolContent = {
  detailedDescription: `
<p><strong>SEO Tools</strong> brings eight client-side search optimization utilities together in one tabbed browser workbench: Meta Tags generator, Robots.txt builder, XML Sitemap builder, Image SEO renamer and alt-text assistant, URL Slug converter, Open Graph card previewer, SERP Title tester, and LLMs.txt generator.</p>

<p>Designed for static sites, Next.js apps, and technical SEOs who prefer privacy-first local workflows, every tab computes outputs directly inside browser memory with instant copy and file download options.</p>
`,
  howTo: [
    "Switch between tabs across the top bar (Meta Tags, Robots.txt, Sitemap, Image SEO, Slug Generator, OG Preview, SERP Tester, or LLMs.txt).",
    "Enter your page details, domain URLs, or target keywords inside the active workbench tab.",
    "Inspect live previews or generated code snippets cleanly alongside validation hints.",
    "Copy the generated HTML/XML/text directly or download config files straight to your project repository.",
  ],
  examples: [
    {
      label: "Prepare a New Landing Page Launch",
      input: "Title + 145-char Meta Description + Open Graph image + clean URL slug",
      output: "Verified SERP length, HTML meta tags block, and sanitized hyphenated slug",
      description: "Handles title scoring, HTML escaping, and slug creation in one session.",
    },
    {
      label: "Configure Search & AI Crawler Files",
      input: "Production domain URL + /admin Disallow rule + /sitemap.xml URL",
      output: "Valid robots.txt, escaped sitemap.xml, and structured llms.txt index",
      description: "Exports standard crawler control files without external generators.",
    },
    {
      label: "Optimize Image Alt Text & Filenames",
      input: "Uploaded product photo + descriptive context",
      output: "SEO-friendly kebab-case filename and concise alt attribute suggestion",
      description: "Turns generic camera filenames like IMG_4821 into descriptive image names.",
    },
  ],
  faq: [
    {
      question: "Which tools are included inside the SEO Tools workbench?",
      answer: "It includes Meta Tags, Robots.txt, Sitemap XML, Image SEO, Slug Generator, OG Preview, SERP Title Tester, and LLMs.txt tabs.",
    },
    {
      question: "Are my unpublished URLs, drafts, or site sitemaps uploaded anywhere?",
      answer: "No. Every tab runs 100% locally in your browser without sending unpublished URLs or copy to any server.",
    },
    {
      question: "Does OG Preview fetch live remote web pages to scrape meta tags?",
      answer: "No. To protect privacy and stay 100% client-side offline, OG Preview previews tags and image URLs you enter directly.",
    },
    {
      question: "Are sitemap XML special characters safely escaped?",
      answer: "Yes. Query-string ampersands and special characters are escaped so exported sitemap.xml files remain well-formed XML.",
    },
    {
      question: "Can I use each sub-tool via its own dedicated URL as well?",
      answer: "Yes. Every tool inside this workbench also has its own standalone page with full technical guides.",
    },
  ],
  useCases: [
    "Bootstrapping essential crawl and social metadata files for new websites.",
    "Running pre-launch SEO hygiene checks locally without third-party SaaS logins.",
    "Switching smoothly between title testing, slug cleanup, and robots/sitemap generation.",
  ],
  commonErrors: [
    {
      error: "Duplicate Brand Suffix or Missing OG Image",
      fix: "Check generated title tags and specify a public https:// og:image URL before publishing.",
    },
  ],
  alternatives: ["Meta Tags Generator", "Sitemap Generator", "Robots.txt Generator"],
};
