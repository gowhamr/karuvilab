import { ToolContent } from '../../registry/types';

export const splitCopy: ToolContent = {
  detailedDescription:
    "<p><strong>Split &amp; Copy</strong> breaks long prompts, logs, CSV dumps, or messages into manageable pieces right inside your browser so every section can be copied individually or all at once with `[index/total]` headers. No input text ever leaves your device, keeping sensitive logs, customer messages, and draft copy completely private.</p><p>Choose from four splitting modes matching common workflows: <strong>Equal Parts</strong> to divide text evenly across N segments, <strong>By Char Count</strong> for strict length limits like SMS segments or chat prompts, <strong>By Delimiter</strong> (supporting `\\n`, `\\t`, commas, or custom strings), and <strong>By Line Count</strong> for batch processing structured files.</p><p>Lower bounds are automatically clamped to safe positive integers so chunk slicing completes instantaneously even on pasted multi-kilobyte blocks.</p>",
  howTo: [
    "Paste your long text block into the Input Text area.",
    "Select Equal Parts, By Char Count, By Delimiter, or By Line Count from the mode bar.",
    "Enter your desired part count, character limit, delimiter string (such as \\n\\n or commas), or lines per chunk.",
    "Copy individual slices from each labeled Chunk panel or click Copy All (Numbered) to copy every chunk separated by dividers."
  ],
  examples: [
    {
      label: "Split Into Fixed Character Chunks",
      description: "Break text cleanly for fixed-width prompt windows or messaging limits.",
      input: "Mode: By Char Count (10) | Hello, this is a test.",
      output: "Chunk 1: 'Hello, thi' | Chunk 2: 's is a tes' | Chunk 3: 't.'"
    },
    {
      label: "Divide Text Equally",
      description: "Split a long transcript across 3 reviewers.",
      input: "Mode: Equal Parts (3)",
      output: "3 evenly balanced Chunk cards with character counts displayed."
    },
    {
      label: "Chunk Log File By Line Count",
      description: "Batch a multi-line export into 50-line groups.",
      input: "Mode: By Line Count (50)",
      output: "Grouped multi-line chunks ready for 1-click individual copying."
    }
  ],
  faq: [
    {
      question: "Does Split & Copy send my pasted text to any server?",
      answer: "No. Text slicing runs purely in your browser using JavaScript string operations."
    },
    {
      question: "What chunk sizes work best for chat or SMS limits?",
      answer: "Use 160 characters for plain GSM SMS, 70 for Unicode/emoji SMS segments, or 2000-4000 characters for social and chat inputs."
    },
    {
      question: "How do I split on double blank lines or tabs?",
      answer: "In By Delimiter mode, type \\n\\n for paragraph breaks or \\t for tab-separated values—escaped sequences are expanded automatically."
    },
    {
      question: "Can I copy all chunks with labels in one click?",
      answer: "Yes. Click Copy All (Numbered) above the output panels to copy every chunk prefixed with [1/N], [2/N], and --- separators."
    },
    {
      question: "Does it work offline?",
      answer: "Yes. Once loaded, all four split modes and clipboard actions work without network access."
    }
  ],
  useCases: [
    "Breaking long LLM system prompts or transcripts into bounded context chunks.",
    "Partitioning large SQL scripts or CSV extracts by line count for safe pasting.",
    "Preparing threaded social posts or SMS campaigns under per-message character limits.",
    "Splitting delimiter-separated payloads into individual copyable items."
  ],
  commonErrors: [
    {
      error: "By Delimiter returns the entire text as a single chunk",
      fix: "Confirm your delimiter string matches the input text (for example, comma vs. newline \\n)."
    },
    {
      error: "Chunk count exceeds expectations",
      fix: "Check whether Equal Parts or By Char Count is currently active and verify trailing newlines in pasted text."
    }
  ],
  alternatives: ["Text Utility", "Word Counter", "Line Sorter & Deduper"]
};
