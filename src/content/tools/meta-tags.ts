import { ToolContent } from '../../registry/types';

export const metaTags: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Meta Tags Generator builds properly escaped HTML metadata blocks—covering primary <code>&lt;title&gt;</code>, <code>description</code>, <code>robots</code>, <code>canonical</code>, Open Graph (<code>og:*</code>), and Twitter Card (<code>name="twitter:*"</code>) tags—alongside a live search snippet preview. Running 100% locally in your browser with zero uploads, it safeguards special characters like quotation marks and ampersands so your page markup stays syntactically clean.</p>

<p>Incomplete or unescaped HTML metadata causes broken social share cards, duplicate URL indexing, and search-result truncation:</p>
<ul>
  <li><strong>Character-Count Guardrails:</strong> Tracks live title length against a 60-character threshold and meta description length against 160 characters, alerting immediately before truncation occurs.</li>
  <li><strong>Open Graph &amp; Twitter Inheritance:</strong> Mirrors your primary title and description automatically into Open Graph and Twitter tags unless you supply dedicated social-card overrides.</li>
  <li><strong>HTML Entity Escaping:</strong> Escapes quotes, ampersands, and angle brackets safely so titles containing punctuation never corrupt meta attributes.</li>
</ul>
`,
  howTo: [
    "Enter your Page Title, Meta Description, optional Keywords, Author, Robots directive, and Canonical URL under Basic SEO.",
    "Configure Open Graph & Twitter overrides (OG Title, OG Description, OG Image URL, OG Type, and Twitter Card) or leave overrides blank to inherit from Basic SEO.",
    "Check the Search Snippet Preview to verify how your title, URL, and description look together.",
    "Copy the generated HTML block and paste it inside the <head> section of your document.",
  ],
  faq: [
    {
      question: "What is the recommended length for titles and meta descriptions?",
      answer: "Keep titles concise under 60 characters and meta descriptions around 120–160 characters so search engines display complete sentences cleanly without ellipsis truncation.",
    },
    {
      question: "Should Twitter meta tags use name= or property=?",
      answer: "The Twitter Card specification expects name=\"twitter:card\", name=\"twitter:title\", name=\"twitter:description\", and name=\"twitter:image\", whereas Open Graph uses property=\"og:*\".",
    },
    {
      question: "Why does meta keywords still appear as an optional field?",
      answer: "Modern search engines like Google ignore the meta keywords tag for ranking, though some legacy intranet search engines or internal CMS pipelines still read it—leave it empty if unused.",
    },
    {
      question: "What happens if OG Title or OG Description is left empty?",
      answer: "The generator automatically falls back to your Page Title and Meta Description for og:* and twitter:* tags so you don't have to type duplicate copy unless customizing social wording.",
    },
    {
      question: "Are my draft URLs or campaign titles uploaded anywhere?",
      answer: "No. HTML escaping, character counting, and snippet previewing all execute locally inside browser memory.",
    },
  ],
  useCases: [
    "Authoring SEO and social share tags for static HTML landing pages.",
    "Validating that page titles containing quotes or '&' generate properly escaped HTML attributes.",
    "Previewing canonical URLs and descriptions before deploying marketing pages.",
    "Generating consistent Open Graph and Twitter Card tags across product launches.",
  ],
  examples: [
    {
      label: "Standard Product Page Markup",
      input: "Title: KaruviLab PDF Merge | Desc: Merge PDF files offline cleanly | Type: website",
      output: "Emits escaped <title>, <meta name=\"description\">, <meta property=\"og:*\">, and <meta name=\"twitter:*\"> tags.",
      description: "Complete copy-ready head block inheriting primary SEO copy into social cards.",
    },
    {
      label: "Quoted Title Safe Escaping",
      input: "Title: Fast \"Zero-Upload\" JSON & CSV Tools",
      output: "<meta name=\"title\" content=\"Fast &quot;Zero-Upload&quot; JSON &amp; CSV Tools\" />",
      description: "Escapes quotes and ampersands so HTML attributes never terminate prematurely.",
    },
    {
      label: "Noindex Staging Page Tags",
      input: "Robots: noindex, nofollow | Title: Internal Release Candidate Notes",
      output: "<meta name=\"robots\" content=\"noindex, nofollow\" />",
      description: "Generates crawler exclusion directives cleanly for private previews.",
    },
  ],
  commonErrors: [
    {
      error: "Using Relative Image Paths in og:image",
      fix: "Social scrapers require an absolute https:// URL (recommended 1200×630 px) rather than /images/card.png.",
    },
    {
      error: "Omitting Attribute Escaping on Titles Containing Quotes",
      fix: "Unescaped double quotes break HTML attribute parsing—always encode quotes as &quot; in meta attributes.",
    },
  ],
  alternatives: ["Open Graph Preview", "SEO Title Optimizer", "Robots.txt Generator", "Sitemap Generator"],
};
