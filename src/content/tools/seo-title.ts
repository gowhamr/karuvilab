import { ToolContent } from '../../registry/types';

export const seoTitle: ToolContent = {
  detailedDescription: `
<p>The <strong>SEO Title Tester</strong> evaluates page <code>&lt;title&gt;</code> tags locally in your browser against length boundaries, keyword placement, numbers, emotional cues, and power words while rendering a clean desktop SERP snippet preview.</p>

<p>Instead of transmitting unreleased headlines or editorial roadmaps to external audit portals, every score update and truncation preview renders immediately on your device with zero uploads.</p>
`,
  howTo: [
    "Type or paste your draft headline into the Your Title field.",
    "Watch the live character counter track the 50–60 character target range.",
    "Inspect the Google Preview card to see how the headline wraps or truncates inside a desktop SERP container.",
    "Review the 100-point SEO Score rubric and checklist notes to sharpen keyword placement and click appeal.",
  ],
  examples: [
    {
      label: "Balanced 56-Character Guide Title",
      input: "10 Proven Ways to Speed Up Core Web Vitals – KV",
      output: "High score with ideal 50–60 length, leading number, power word, and zero cutoff",
      description: "Combines clear intent, numbers, and compact branding cleanly.",
    },
    {
      label: "Over-Length Title Truncated Past 60 Chars",
      input: "The Complete Ultimate Beginner Engineering Handbook for Modern High-Performance Web Applications in 2026",
      output: "Flagged over 60-character limit with truncation preview shown",
      description: "Prompts trimming boilerplate before important keywords get clipped.",
    },
    {
      label: "Too-Short Generic Label",
      input: "Calculator",
      output: "Low score warning that <40 characters misses search context and modifier keywords",
      description: "Highlights under-utilized SERP space clearly.",
    },
  ],
  faq: [
    {
      question: "What is the sweet spot for SEO title character count?",
      answer: "Most desktop search results display roughly 50–60 characters cleanly (~600px wide), though wide uppercase glyphs clip sooner than lowercase letters.",
    },
    {
      question: "How is the 0–100 SEO Score calculated?",
      answer: "It scores length (25 pts), leading keyword placement (20 pts), power words (20 pts), emotional resonance (15 pts), and numbers (10 pts).",
    },
    {
      question: "Does Google always display the exact <title> tag verbatim?",
      answer: "No. Search engines may rewrite overly long, keyword-stuffed, or repetitive titles using H1 headings or anchor text.",
    },
    {
      question: "Should brand suffixes be duplicated in title tags?",
      answer: "No. Attach one concise brand suffix (e.g., '– Brand') cleanly so extra separator pipes don't push the main keyword off-screen.",
    },
    {
      question: "Does SEO Title Tester upload my drafts?",
      answer: "No. All string analysis and scoring execute 100% locally in your browser.",
    },
  ],
  useCases: [
    "Tightening blog post and tool headlines before publishing.",
    "Checking landing page title tags for CTR balance without truncation.",
    "Eliminating duplicate brand strings and vague generic titles during audits.",
  ],
  commonErrors: [
    {
      error: "Main Keyword Placed at the End",
      fix: "Front-load the primary topic in the first 3–4 words so users and truncated snippets still show what the page solves.",
    },
  ],
  alternatives: ["Meta Tags Generator", "OG Preview", "Slug Generator", "SEO Tools"],
};
