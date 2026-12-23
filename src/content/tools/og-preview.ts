import { ToolContent } from '../../registry/types';

export const ogPreview: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Open Graph Preview renders live social and search result mockups side-by-side—Google Search snippet, Facebook / Open Graph card, and Twitter / X Card (<code>summary</code> or <code>summary_large_image</code>)—as you edit your page title, description, canonical URL, site name, and OG image URL. Running 100% locally in your browser with zero scraping proxies or third-party tracking, it helps you spot awkward title truncation and missing thumbnails before publishing.</p>

<p>Clean link cards directly improve social click-through rates, yet small mistakes in title length or card format frequently ruin first impressions:</p>
<ul>
  <li><strong>Multi-Platform Previews at Once:</strong> Inspect how headlines clamp at one line on social cards versus full Google snippet styling without switching tabs.</li>
  <li><strong>Image URL Verification:</strong> Validates image protocols cleanly and alerts you immediately if an OG image thumbnail fails to load in the browser.</li>
  <li><strong>Twitter Card Mode Switching:</strong> Toggle between compact <code>summary</code> square thumbnails and wide <code>summary_large_image</code> hero layouts.</li>
</ul>
`,
  howTo: [
    "Enter your canonical page URL, Page Title, Meta Description, and Site Name in the left panel.",
    "Optionally paste an HTTPS OG Image URL to test banner cropping and image loading.",
    "Switch the Twitter Card selector between summary and summary_large_image.",
    "Review the Google Search, Facebook / Open Graph, and Twitter / X Card previews live and refine lengths until nothing important truncates.",
  ],
  faq: [
    {
      question: "Does this tool crawl my live URL automatically?",
      answer: "No. To protect privacy and stay 100% client-side without external proxy servers, you enter the title, description, URL, and image URL directly to preview how cards render.",
    },
    {
      question: "What OG image dimensions work best across Facebook and X/Twitter?",
      answer: "A 1.91:1 landscape image at 1200×630 pixels works cleanly for Facebook Open Graph and summary_large_image Twitter cards without awkward cropping.",
    },
    {
      question: "Why didn't an updated OG image show immediately on social media after publishing?",
      answer: "Social platforms aggressively cache fetched og:* tags per URL. After updating your HTML metadata, run the URL through each platform's sharing debugger or card validator to refresh cache.",
    },
    {
      question: "What is the difference between summary and summary_large_image on Twitter/X?",
      answer: "summary renders a compact square thumbnail beside the title and description, while summary_large_image spans a wide horizontal cover image above the headline.",
    },
    {
      question: "Can I preview a base64 data URL before uploading an OG banner?",
      answer: "Yes. Both https:// URLs and base64 image data URIs load cleanly inside the local preview cards.",
    },
  ],
  useCases: [
    "Checking whether a blog post headline truncates on Facebook and Twitter share cards.",
    "Comparing compact summary versus large-image hero layouts before choosing twitter:card.",
    "Previewing draft landing-page metadata locally before public deployment.",
    "Teaching editorial teams how URL hostname, og:title, and description compose rich links.",
  ],
  examples: [
    {
      label: "Blog Post Large Social Card",
      input: "Title: ISO 8583 vs ISO 20022 Guide | Card: summary_large_image | Image: https://example.com/iso.png",
      output: "Renders wide hero cover card for Facebook/X plus clean Google search snippet.",
      description: "Verifies headline truncation and image aspect framing across all three previews.",
    },
    {
      label: "Documentation Summary Card",
      input: "Title: API Reference v2 | Card: summary | Site Name: Acme Docs",
      output: "Renders compact side-by-side square thumbnail layout for Twitter/X.",
      description: "Tests compact card readability when documentation logos replace wide hero art.",
    },
    {
      label: "Text-Only Fallback Preview",
      input: "Image: (empty) | URL: https://karuvilab.com/developer-tools/meta-tags/",
      output: "Displays fallback placeholder warning inside Facebook and X card previews.",
      description: "Reminds editors to supply an og:image URL before sharing externally.",
    },
  ],
  commonErrors: [
    {
      error: "Using Localhost or Auth-Gated URLs for og:image",
      fix: "Social platform crawlers fetch images from the public internet—always verify og:image resolves publicly over HTTPS without login walls.",
    },
    {
      error: "Writing Titles Longer Than 60–70 Characters",
      fix: "Long headlines clip to '...' inside single-line Facebook and Twitter cards—frontload keywords in the first 50 characters.",
    },
  ],
  alternatives: ["Meta Tags Generator", "SEO Title Optimizer", "Robots.txt Generator"],
};
