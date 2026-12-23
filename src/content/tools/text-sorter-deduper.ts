import { ToolContent } from '../../registry/types';

export const textSorterDeduperContent: ToolContent = {
  detailedDescription: `
<p>The <strong>Text Sorter &amp; Deduplicator</strong> sorts multi-line lists alphabetically (<strong>A–Z</strong> / <strong>Z–A</strong>) or by character length, removes duplicate entries while tracking total vs unique counts, trims leading/trailing line whitespace, reverses order, and randomizes lines using unbiased Fisher–Yates shuffling directly inside your browser.</p>

<p>Your original list stays safe in the input pane when previewing results, with one-click Undo and optional "Use Output as Input" chaining so multi-step cleanup workflows stay effortless and non-destructive offline.</p>
`,
  howTo: [
    "Paste your list (one item per line) into the Input Text area to inspect live Total, Unique, and Duplicate counts.",
    "Choose an action: A-Z, Z-A, Dedupe, Shuffle, Length, Reverse, or Trim.",
    "Review the processed list in Processed Output without overwriting your original source lines.",
    "Optionally click Use Output as Input to chain another action (such as Trim followed by Dedupe), or click Copy.",
  ],
  examples: [
    {
      label: "Clean & Deduplicate Email List",
      input: "40 lines including 9 duplicate entries",
      output: "31 unique entries in original first-seen order + exact 'Duplicates: 9' stat card",
      description: "Preserves first appearance cleanly while eliminating repeated rows.",
    },
    {
      label: "Sort Short Tags by Character Length",
      input: "Multi-line keyword list -> Length button",
      output: "Lines ordered shortest-to-longest cleanly for quick inspection",
      description: "Identifies overly long titles or tags at a glance.",
    },
    {
      label: "Chain Trim + Sort A–Z Safely",
      input: "Click Trim -> click Use Output as Input -> click A-Z (or Undo anytime)",
      output: "Whitespace-free alphabetically sorted list with full Undo protection",
      description: "Prevents accidental data loss while chaining multiple list transforms.",
    },
  ],
  faq: [
    {
      question: "Are my pasted lists uploaded to any server?",
      answer: "No. Sorting, deduplicating, trimming, and shuffling run completely locally inside your browser.",
    },
    {
      question: "Does Dedupe change line order?",
      answer: "No. Dedupe uses first-seen Set filtering so unique lines retain their original relative sequence.",
    },
    {
      question: "Does running an action permanently overwrite my input text?",
      answer: "No. Results appear in the separate Processed Output box so you can compare, copy, or explicitly choose Use Output as Input when chaining steps.",
    },
    {
      question: "How does Shuffle randomize lines?",
      answer: "Shuffle uses an unbiased Fisher–Yates algorithm across every non-empty line.",
    },
    {
      question: "Can it work offline?",
      answer: "Yes. Once loaded, all text sorting utilities function cleanly offline.",
    },
  ],
  useCases: [
    "Cleaning repeated domains, IP logs, or email recipients exported from spreadsheets.",
    "Sorting ENV keys, dependency lists, or glossaries alphabetically before commits.",
    "Randomizing quiz items, giveaway participants, or study flashcards locally.",
  ],
  commonErrors: [
    {
      error: "Duplicate Counts Missed Trailing Spaces",
      fix: "Run Trim first and click Use Output as Input before Dedupe so 'apple ' and 'apple' merge cleanly.",
    },
  ],
  alternatives: ["Text Case Converter", "Word Counter", "Diff Checker"],
};
