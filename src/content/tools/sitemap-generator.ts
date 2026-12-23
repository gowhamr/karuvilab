import { ToolContent } from '../../registry/types';

export const sitemapGenerator: ToolContent = {
  detailedDescription: `
<p>The <strong>Sitemap Generator</strong> builds standards-compliant <code>sitemap.xml</code> files alongside CSV and JSON exports directly inside your browser. Edit individual routes visually, import dozens of relative paths in bulk, configure <code>lastmod</code> dates, <code>changefreq</code>, and <code>priority</code> values, and export valid XML with escaped query characters.</p>

<p>Because generation runs completely offline in browser memory, pre-launch route maps and internal staging slugs stay private on your machine until you deploy.</p>
`,
  howTo: [
    "Set your Website Base URL (such as https://example.com) in the Base Settings panel.",
    "Use the Visual Editor tab to add, rename, or remove URL paths alongside priority and frequency controls, or switch to Bulk Import.",
    "Verify that all generated <loc> URLs reflect your canonical trailing-slash format.",
    "Copy the XML output directly or export sitemap.xml, CSV, or JSON files cleanly to your device.",
  ],
  examples: [
    {
      label: "Static Marketing Site Sitemap",
      input: "Base: https://example.com, Paths: /, /pricing/, /docs/ with weekly frequency",
      output: "Valid UTF-8 <urlset> XML containing <loc>, <lastmod>, <changefreq>, and <priority>",
      description: "Ready-to-deploy sitemap.xml for sites without automatic generators.",
    },
    {
      label: "Bulk-Import Documentation Routes",
      input: "Paste 25 relative paths in Bulk Import with priority 0.8 and weekly freq",
      output: "25 populated entries in the Visual Editor table exported in one XML file",
      description: "Avoids repetitive form clicking when launching large docs sections.",
    },
    {
      label: "Escape Query Strings Safely",
      input: "URL: /search?category=pdf&sort=popular",
      output: "<loc>https://example.com/search?category=pdf&amp;sort=popular</loc>",
      description: "Escapes XML ampersands automatically so parsers never throw malformed-entity errors.",
    },
  ],
  faq: [
    {
      question: "What is the limit per XML sitemap file?",
      answer: "Search engines support up to 50,000 URLs or 50MB uncompressed per individual sitemap file. Larger sites split URLs across a sitemap index.",
    },
    {
      question: "Are query-string ampersands and special characters escaped?",
      answer: "Yes. All URLs and attributes are XML-escaped (&amp;, &lt;, &gt;, quotes) automatically during XML generation.",
    },
    {
      question: "Do all sitemap entries need dynamic today timestamps?",
      answer: "No. Setting genuine content-update dates on <lastmod> instead of identical build timestamps helps crawlers prioritize actually updated pages.",
    },
    {
      question: "Does Sitemap Generator crawl my live domain over the network?",
      answer: "No. It runs 100% locally offline based on paths you enter or bulk-import.",
    },
    {
      question: "Where should I reference my deployed sitemap?",
      answer: "Host sitemap.xml at your domain root, reference it via Sitemap: in robots.txt, and submit it inside Google Search Console / Bing Webmaster Tools.",
    },
  ],
  useCases: [
    "Generating sitemap.xml for static HTML or custom-built web apps.",
    "Exporting structured URL inventories to CSV or JSON for SEO audits.",
    "Preparing multi-page sitemap bundles locally before launch.",
  ],
  commonErrors: [
    {
      error: "Sitemap Fails Validation on Relative URLs",
      fix: "Ensure Base URL includes https:// and domain name so every <loc> resolves to an absolute URL.",
    },
  ],
  alternatives: ["Robots.txt Generator", "Meta Tags Generator", "SEO Tools"],
};
