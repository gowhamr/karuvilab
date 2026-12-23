import { ToolContent } from '../../registry/types';

export const grammarChecker: ToolContent = {
  detailedDescription:
    "<p>The <strong>Grammar &amp; Spell Checker</strong> inspects your drafts for common spelling mistakes, basic subject-verb agreement errors, article usage (a vs. an), passive voice, repeated filler words, punctuation spacing, and Flesch-Kincaid readability scores completely inside your browser. By executing analysis inside a dedicated Web Worker with bundled client-side dictionaries and rule matchers, every word you write stays strictly on your device with zero cloud API calls.</p><p>Select Standard, Formal, Casual, or Academic writing tone profiles to tailor style suggestions—such as flagging contractions in formal writing or overly complex vocabulary in casual drafts. Click any underlined issue or review the categorized Suggestions panel to apply single fixes, batch-apply non-overlapping corrections with Fix All, or add domain terms and proper nouns to your persistent local Personal Dictionary in IndexedDB.</p><p>This utility is honest about its scope: it uses deterministic linguistic heuristics and dictionary lookups rather than a remote large language model, making it fast, private, and offline-resilient for emails, documentation, and quick proofreading.</p>",
  howTo: [
    "Type or paste your draft into the rich editor, or click Sample Text to preview detection across spelling, grammar, and style rules.",
    "Choose Standard, Formal, Casual, or Academic from the Tone selector to match your target audience.",
    "Allow the background Web Worker a moment to finish checking; filter suggestions by All, Spelling, Grammar, Style, or Clarity.",
    "Click any suggested Fix button to patch a span in place, click Fix All to resolve non-overlapping issues at once, or click Ignore to save specialized words to your local Personal Dictionary.",
    "Copy the revised plain text or export it locally as grammar-checked.txt."
  ],
  examples: [
    {
      label: "Subject-Verb & Article Correction",
      description: "Detects basic agreement slips and a/an article mismatches.",
      input: "She are buying an book before tomorrow.",
      output: "Flags 'She are' -> 'She is' and 'an book' -> 'a book' with 1-click fixes."
    },
    {
      label: "Formal Tone & Conciseness Check",
      description: "Flags passive constructions, filler words, and contractions in Formal mode.",
      input: "Tone: Formal | The update was basically pushed cleanly, it's live.",
      output: "Highlights passive voice, filler word 'basically', and contraction \"it's\"."
    },
    {
      label: "Domain Vocabulary Whitelisting",
      description: "Saves technical identifiers or brand names so they aren't re-flagged.",
      input: "Click Ignore on custom acronym 'KaruviLab'",
      output: "Persists term to IndexedDB Personal Dictionary across browser sessions."
    }
  ],
  faq: [
    {
      question: "Does this grammar checker use a remote AI or LanguageTool server?",
      answer: "No. Checking runs client-side in a Web Worker using bundled dictionaries and rule-based pattern matching, never transmitting text to cloud servers."
    },
    {
      question: "Is it as comprehensive as Grammarly or server-side LLMs?",
      answer: "No. Because it relies on fast client-side heuristics rather than cloud neural networks, it focuses on common spelling, spacing, passive voice, readability, and basic grammar errors—ideal for quick private proofreading."
    },
    {
      question: "Where is my Personal Dictionary stored?",
      answer: "Ignored words and selected tone preferences persist locally inside your browser's IndexedDB store."
    },
    {
      question: "Can I check technical documentation with URLs or filenames?",
      answer: "Yes. Punctuation spacing rules skip common URLs, domain names, and numeric decimals like v2.1 to reduce false positives."
    },
    {
      question: "Does it work offline?",
      answer: "Yes. After loading the page and dictionary assets, grammar and readability checks run offline on your device."
    }
  ],
  useCases: [
    "Proofreading confidential emails and internal memos without leaking text to third-party APIs.",
    "Checking Flesch-Kincaid readability grades and sentence lengths on documentation drafts.",
    "Trimming filler words and passive voice in blog posts before publishing.",
    "Building a persistent domain vocabulary ignore-list for engineering teams."
  ],
  commonErrors: [
    {
      error: "Correct proper noun or technical term underlined as misspelled",
      fix: "Click Ignore on the spelling suggestion card to save the term to your local Personal Dictionary."
    },
    {
      error: "Long document input rejected",
      fix: "Browser worker analysis caps individual checks at 500 KB of text; split larger manuscripts into chapters or sections."
    }
  ],
  alternatives: ["Word Counter", "Markdown Editor", "Text Utility"]
};
