import { ToolContent } from '../../registry/types';

export const llmsTxtGeneratorContent: ToolContent = {
  detailedDescription: `
<p>The KaruviLab LLMs.txt Generator helps webmasters, documentation authors, and engineering teams compose clean, specification-compliant <code>llms.txt</code> Markdown manifests right in the browser. Running 100% locally with zero telemetry and zero server uploads, it converts project titles, concise summaries, custom agent instructions, and important documentation links into ready-to-publish Markdown that language models and AI browsing agents can parse without HTML clutter.</p>

<p>Modern coding assistants and answer engines lose accuracy and burn context tokens when forced to scrape navigation menus, scripts, and styling boilerplate from full HTML pages. Providing an explicit <code>llms.txt</code> roadmap guides crawlers straight to authoritative pages:</p>
<ul>
  <li><strong>Structured Markdown Header:</strong> Formats your project name as an H1 heading followed by a clean blockquote summary following the emerging <code>llms.txt</code> convention.</li>
  <li><strong>Agent Rules &amp; Instructions Section:</strong> Lets you add guidance for documentation lookups, API usage hints, or attribution preferences under a clear <code>## Instructions</code> block.</li>
  <li><strong>Dynamic Important URLs List:</strong> Add multiple Markdown links with custom titles and descriptive notes rendered cleanly under <code>## Important URLs</code>, then copy or download <code>llms.txt</code> directly.</li>
</ul>
`,
  howTo: [
    "Enter your Project Title and concise Description in the Project Info fields.",
    "Optionally add system prompts or navigation guidance under Agent Instructions.",
    "Click Add Link under Important URLs to append key documentation pages, titles, and optional notes.",
    "Inspect the live Generated llms.txt output and click Copy or Download llms.txt to save the file.",
  ],
  faq: [
    {
      question: "What is an llms.txt file?",
      answer: "An llms.txt file is a Markdown manifest placed at the root of a website to help Large Language Models and AI agents discover concise, high-signal pages and navigation guidance.",
    },
    {
      question: "Where should I host the generated llms.txt file?",
      answer: "Place llms.txt at the root of your public domain (for example https://example.com/llms.txt) so automated agents and tools can check a predictable path.",
    },
    {
      question: "Does llms.txt replace robots.txt or sitemap.xml?",
      answer: "No. Keep robots.txt for crawler access rules and sitemap.xml for search indexing. llms.txt complements them by surfacing human-readable summaries and key Markdown/doc links for AI tools.",
    },
    {
      question: "Can I omit Agent Instructions or Important URLs if I only want a summary?",
      answer: "Yes. Every section is optional and automatically excluded if left blank, so you get valid, minimal Markdown with zero empty headings.",
    },
    {
      question: "Are my unpublished documentation URLs sent to any external server?",
      answer: "No. The Markdown file is built entirely inside browser memory and never uploaded anywhere.",
    },
  ],
  useCases: [
    "Publishing a curated documentation roadmap for open-source libraries and developer APIs.",
    "Pointing AI coding assistants to clean OpenAPI specs and SDK quickstarts.",
    "Providing plain-text product context for SaaS marketing and help center sites.",
    "Maintaining consistent Markdown manifests across multi-product developer portals.",
  ],
  examples: [
    {
      label: "Developer API Docs Manifest",
      input: "Title: Acme API | Desc: REST SDK for payments | URL: https://docs.acme.test/api.md (API Reference)",
      output: "# Acme API\\n\\n> REST SDK for payments\\n\\n## Important URLs\\n\\n- [API Reference](https://docs.acme.test/api.md)",
      description: "Clean root llms.txt index guiding coding assistants directly to Markdown API docs.",
    },
    {
      label: "Docs Site with Agent Rules",
      input: "Title: KitUI | Instructions: Prefer TypeScript examples over JS | 2 links",
      output: "Generates H1 heading, ## Instructions section, and bulleted Markdown links.",
      description: "Includes explicit prompt guidance alongside important resource URLs.",
    },
    {
      label: "Minimal Project Overview",
      input: "Title: NoteVault | Desc: Offline-first Markdown notes app",
      output: "# NoteVault\\n\\n> Offline-first Markdown notes app",
      description: "Compact header-only manifest when links are added later.",
    },
  ],
  commonErrors: [
    {
      error: "Declaring llms.txt Inside robots.txt Sitemap Directives",
      fix: "Do not add https://example.com/llms.txt as a Sitemap: line in robots.txt—search crawlers expect valid XML sitemaps there and treat plain text manifests as invalid sitemaps.",
    },
    {
      error: "Using Relative Paths Instead of Full URLs in Important URLs",
      fix: "Use full https:// URLs when external AI tools read llms.txt from outside your domain context.",
    },
  ],
  alternatives: ["Robots.txt Generator", "Sitemap Generator", "Meta Tags Generator"],
};
