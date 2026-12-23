import { ToolContent } from '../../registry/types';

export const urlCleaner: ToolContent = {
  detailedDescription:
    "<p>The <strong>URL Cleaner</strong> removes UTM analytics parameters, ad click identifiers, social referral tags, and marketing trackers from pasted links inside your browser. Using the standard browser `URL` and `URLSearchParams` parser locally, it preserves functional query parameters (such as search queries or pagination IDs) while stripping dozens of common tracking keys with zero server requests.</p><p>Supported tracking categories include Google Analytics (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `utm_id`), Google Ads (`gclid`, `gclsrc`, `dclid`), Meta/Instagram (`fbclid`, `fb_source`, `fb_ref`, `igshid`, `igsh`, `mibextid`), Microsoft (`msclkid`), Mailchimp (`mc_eid`, `mc_cid`), TikTok (`ttclid`), X/Twitter (`twclid`), HubSpot (`_hsenc`, `_hsmi`, `hsCtaTracking`), and common referral/affiliate tokens (`ref`, `source`, `affiliate`, `partner`, `campaign`).</p><p>Once sanitized, inspect the exact count of stripped parameters, length savings percentage, and chips listing every removed key before copying the shortened canonical link—completely offline.</p>",
  howTo: [
    "Paste a full URL beginning with https:// or http:// into the Paste URL box.",
    "Inspect the Cleaned URL output field, which updates instantaneously as you type.",
    "Review the Parameters Removed count, URL Shorter percentage, and list of stripped tracking keys.",
    "Click Copy inside the Cleaned URL result card to copy the privacy-clean link."
  ],
  examples: [
    {
      label: "Strip Newsletter UTM Tags",
      description: "Removes campaign attribution parameters while keeping destination path intact.",
      input: "https://example.com/blog?utm_source=newsletter&utm_medium=email&fbclid=abc123",
      output: "https://example.com/blog"
    },
    {
      label: "Preserve Functional Query Params",
      description: "Keeps required search parameters while stripping ad click IDs.",
      input: "https://shop.example/search?q=keyboard&gclid=Cj0KCQjw",
      output: "https://shop.example/search?q=keyboard"
    },
    {
      label: "Clean Social Share Links",
      description: "Removes mobile app share identifiers from Instagram or TikTok links.",
      input: "https://example.com/post/42?igshid=MWZjMTM2ODFkZg==",
      output: "https://example.com/post/42"
    }
  ],
  faq: [
    {
      question: "Which tracking parameters are stripped?",
      answer: "The cleaner removes common UTM tags, gclid/dclid/gclsrc, fbclid/fb_source/fb_ref, igshid/igsh/mibextid, msclkid, mc_eid/mc_cid, ttclid, twclid, yclid, HubSpot tags (_hsenc/_hsmi/hsCtaTracking), and affiliate/referral keys like ref and partner."
    },
    {
      question: "Are my pasted URLs uploaded or logged?",
      answer: "No. URL parsing runs purely in your browser using JavaScript's built-in URL API with zero server requests."
    },
    {
      question: "Will functional parameters like ?page=2 or ?q=search stay intact?",
      answer: "Yes. Only recognized tracking parameters in the filter set are deleted, leaving application query parameters intact."
    },
    {
      question: "What if the cleaned URL breaks an affiliate portal redirect?",
      answer: "Certain affiliate or referral links depend on ref or partner parameters for routing or attribution; verify destination loading before sharing if attribution is intentional."
    },
    {
      question: "Does URL Cleaner work offline?",
      answer: "Yes. Parsing and parameter stripping work offline without internet access."
    }
  ],
  useCases: [
    "Cleaning bloated promotional links before pasting them into chat messages, articles, or bookmarks.",
    "Inspecting which trackers a newsletter or social link embedded.",
    "Producing cleaner canonical URLs for markdown notes and technical docs.",
    "Protecting personal social graph attribution when re-sharing articles."
  ],
  commonErrors: [
    {
      error: "Invalid URL warning appears",
      fix: "Confirm the URL starts with a valid scheme prefix such as https:// or http://."
    },
    {
      error: "Shortened URL shows 0% reduction",
      fix: "The pasted link did not contain any recognized tracking query parameters."
    }
  ],
  alternatives: ["URL Parser & Builder", "URL Encoder / Decoder"]
};
