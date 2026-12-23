import { ToolContent } from '../../registry/types';

export const slugGenerator: ToolContent = {
  detailedDescription: `
<p>The <strong>Slug Generator</strong> turns headlines, product names, and accented titles into clean, URL-safe slugs inside your browser in either <strong>single</strong> or <strong>bulk</strong> mode. It normalizes Unicode diacritics cleanly, strips punctuation, supports optional stop-word filtering, enforces custom max-length bounds without trailing separators, and previews kebab-case, snake_case, and custom variations side by side.</p>
`,
  howTo: [
    "Stay in Single mode to preview multiple slug formats live, or switch to Bulk mode for multi-line title lists.",
    "Choose your preferred Separator (Hyphen - or Underscore _) and configure Max Length.",
    "Optionally toggle lowercase formatting and English stop-word removal (a, the, of, in, for).",
    "Copy individual kebab-case, snake_case, or custom slugs straight into your CMS or router.",
  ],
  examples: [
    {
      label: "Clean Blog Post URL Slug",
      input: "10 Proven Ways to Boost Core Web Vitals in 2026!",
      output: "10-proven-ways-to-boost-core-web-vitals-in-2026",
      description: "Strips punctuation cleanly and normalizes spacing to SEO-friendly hyphens.",
    },
    {
      label: "Strip Diacritics from International Titles",
      input: "Café Crème & Résumé Guide",
      output: "cafe-creme-resume-guide",
      description: "Applies Unicode NFD decomposition so accented Latin letters degrade cleanly to ASCII.",
    },
    {
      label: "Concise Slug via Stop-Word Removal",
      input: "How to Build a Fast API in the Browser | Stop words: ON",
      output: "how-build-fast-api-browser",
      description: "Shortens verbose article titles to focus on high-signal keywords.",
    },
  ],
  faq: [
    {
      question: "Should URLs use hyphens or underscores?",
      answer: "Google treats hyphens (-) as word separators and underscores (_) as word joiners, so hyphens are strongly preferred for readable public SEO URLs.",
    },
    {
      question: "How are accented letters handled?",
      answer: "The tool normalizes Unicode text into decomposed marks (NFD) and removes combining diacritics cleanly before sanitizing characters.",
    },
    {
      question: "Can I generate slugs for dozens of articles at once?",
      answer: "Yes. Switch to the Bulk tab and paste one title per line to output clean slugs for every line simultaneously.",
    },
    {
      question: "Is a slug cut mid-character cleanly if I set a Max Length?",
      answer: "After slicing to Max Length, trailing separator characters are automatically stripped so slugs never end in a dangling hyphen.",
    },
    {
      question: "Is any title text sent to a server?",
      answer: "No. Normalization and regex cleanup happen 100% locally in your browser.",
    },
  ],
  useCases: [
    "Standardizing CMS permalink slugs across blog and documentation launches.",
    "Converting bulk CSV product titles into clean route segments.",
    "Preventing encoded spaces (%20) and broken punctuation in shared links.",
  ],
  commonErrors: [
    {
      error: "Changing Existing Published Slugs Without Redirects",
      fix: "Whenever renaming an already indexed page slug, add a permanent 301 redirect from the old URL to avoid broken 404s.",
    },
  ],
  alternatives: ["SEO Title Tester", "URL Encoder", "Meta Tags Generator"],
};
