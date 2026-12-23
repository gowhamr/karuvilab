import { ToolContent } from '../../registry/types';

export const textCaseConverter: ToolContent = {
  detailedDescription: `
<p>The <strong>Text Case Converter</strong> transforms headings, variable identifiers, and editorial copy instantly across nine formats—<strong>UPPERCASE</strong>, <strong>lowercase</strong>, <strong>Sentence case</strong>, <strong>Title Case</strong>, <strong>camelCase</strong>, <strong>PascalCase</strong>, <strong>snake_case</strong>, <strong>kebab-case</strong>, and <strong>aLtErNaTiNg cAsE</strong>—directly inside your browser.</p>

<p>Unlike naive split converters that preserve dangling punctuation inside programming identifiers or break multi-line headings, KaruviLab extracts clean Unicode word boundaries for identifier conversions so pasted titles and accented words transform cleanly offline with zero server tracking.</p>
`,
  howTo: [
    "Paste or type text into the Input Text box (headings, multi-line sentences, or identifier names).",
    "Click any of the 9 case chips under Choose Case—such as Title Case, camelCase, or snake_case.",
    "Inspect the transformed result immediately in the live Output box.",
    "Click Copy in the result panel to copy your converted text straight to the clipboard.",
  ],
  examples: [
    {
      label: "Headline to Clean camelCase Identifier",
      input: "  User profile settings! -> camelCase",
      output: "userProfileSettings",
      description: "Strips surrounding whitespace/punctuation and lowercases the leading segment cleanly.",
    },
    {
      label: "API Field to snake_case",
      input: "monthlyPaymentAmount -> snake_case",
      output: "monthly_payment_amount",
      description: "Splits camelCase capitals accurately into lowercase underscore tokens.",
    },
    {
      label: "Multi-line Caps Lock Recovery",
      input: "FIRST LINE\\nSECOND SENTENCE. THIRD! -> Sentence case",
      output: "First line\\nSecond sentence. Third!",
      description: "Restores sentence boundaries cleanly across punctuation and line breaks.",
    },
  ],
  faq: [
    {
      question: "Is my pasted text uploaded or stored externally?",
      answer: "No. Case transformation executes synchronously in browser memory with zero network calls.",
    },
    {
      question: "Does Text Case Converter work offline?",
      answer: "Yes. Once loaded, all nine formatting modes operate offline cleanly.",
    },
    {
      question: "Are accented Unicode letters preserved in Title, camelCase, and snake_case?",
      answer: "Yes. Unicode-aware word tokenization preserves accented Latin/international characters instead of dropping them.",
    },
    {
      question: "How does camelCase differ from PascalCase?",
      answer: "camelCase starts the first word in lowercase (userProfileId), whereas PascalCase capitalizes every word including the first (UserProfileId).",
    },
    {
      question: "When should I use kebab-case vs snake_case?",
      answer: "Use kebab-case (my-url-slug) for URLs and CSS tokens, and snake_case (user_account_id) for Python variables or SQL column names.",
    },
  ],
  useCases: [
    "Reformatting Accidental CAPS LOCK emails back into clean Sentence case.",
    "Converting JSON property names between camelCase and snake_case conventions.",
    "Normalizing messy spreadsheet column labels into code-ready identifiers offline.",
  ],
  commonErrors: [
    {
      error: "Acronyms Split Mid-Word",
      fix: "Consecutive uppercase acronyms followed by a lowercase word (e.g. HTMLParser -> html_parser) split cleanly at the final boundary.",
    },
  ],
  alternatives: ["Text Sorter & Deduplicator", "Slug Generator", "Word Counter"],
};
