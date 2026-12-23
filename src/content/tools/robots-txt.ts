import { ToolContent } from '../../registry/types';

export const robotsTxt: ToolContent = {
  detailedDescription: `
<p>The <strong>Robots.txt Generator</strong> builds clean, standards-compliant <code>robots.txt</code> crawler directives locally inside your browser. Configure multiple <code>User-agent</code> rule blocks, specify <code>Allow</code> and <code>Disallow</code> path lists, add optional crawl delays, and attach your XML sitemap URL before copying or downloading the final file.</p>

<p>Everything runs privately on your device with zero uploads, making it fast to scaffold crawl rules for staging environments, documentation subdomains, or production sites before deployment.</p>
`,
  howTo: [
    "Edit the default User-agent rule set (* for all crawlers, or specific bots such as Googlebot).",
    "Enter allowed and disallowed URL paths separated by commas or newlines.",
    "Optionally add a Crawl-delay value in seconds or click Add User-agent Rule Set for bot-specific blocks.",
    "Specify your canonical XML sitemap URL, then copy or download the generated robots.txt file.",
  ],
  examples: [
    {
      label: "Block Admin & Internal Search Paths",
      input: "User-agent: *, Allow: /, Disallow: /admin/, /search, Sitemap: https://example.com/sitemap.xml",
      output: "Valid multi-line robots.txt referencing sitemap.xml",
      description: "Allows public indexing while conserving crawl budget on admin panels.",
    },
    {
      label: "Disallow Entire Staging Site",
      input: "User-agent: *, Disallow: /",
      output: "User-agent: *\\nDisallow: /",
      description: "Tells well-behaved bots not to crawl pre-production mirrors.",
    },
    {
      label: "Separate Rule for AI or Image Crawlers",
      input: "Rule 1: User-agent * (Allow /) | Rule 2: User-agent GPTBot (Disallow /private/)",
      output: "Multi-block robots.txt with blank-line separated user-agent stanzas",
      description: "Controls crawler permissions per bot cleanly.",
    },
  ],
  faq: [
    {
      question: "Does blocking a URL in robots.txt guarantee it cannot appear in Google?",
      answer: "No. Disallow prevents crawling the page content, but if external pages link to the URL Google can still index the address without a snippet. Use noindex HTTP headers or meta tags on crawlable pages to block indexing.",
    },
    {
      question: "Where should I deploy the downloaded robots.txt file?",
      answer: "Upload it directly to the exact root of your domain (https://yourdomain.com/robots.txt). Each subdomain needs its own root file.",
    },
    {
      question: "Are path rules in robots.txt case-sensitive?",
      answer: "User-agent tokens are matched case-insensitively, whereas path prefixes like /Admin/ vs /admin/ are case-sensitive.",
    },
    {
      question: "Should I list llms.txt inside Sitemap: in robots.txt?",
      answer: "No. Sitemap: lines in robots.txt should reference valid XML sitemaps only; search parsers reject plain-text or Markdown files listed as sitemaps.",
    },
    {
      question: "Are my site URLs or paths sent anywhere during generation?",
      answer: "No. All string assembly and text file download run locally in browser memory.",
    },
  ],
  useCases: [
    "Drafting multi-agent crawl rules for new Next.js, Astro, or static websites.",
    "Blocking crawler access to cart, account, or parameterized internal search URLs.",
    "Attaching clean XML sitemap directives for Google and Bing.",
  ],
  commonErrors: [
    {
      error: "Accidentally Blocking All Site Assets",
      fix: "Confirm Disallow: / is never left active in production and keep CSS/JS bundles crawlable so search renderers work.",
    },
  ],
  alternatives: ["XML Sitemap Generator", "Meta Tags Generator", "SEO Title Tester"],
};
