import { ToolContent } from '../../registry/types';

export const wordCounter: ToolContent = {
  detailedDescription: `
<p>The <strong>Word Counter</strong> measures words, characters (with and without spaces), sentences, paragraphs, and estimated reading time in real time directly inside your browser—plus supports dropping local <code>.txt</code> or Microsoft Word <code>.docx</code> files up to 2MB for instant offline counting.</p>

<h3>Unicode Grapheme &amp; Multi-Language Accuracy via Intl.Segmenter</h3>
<p>Naive counters using <code>text.split(' ')</code> break completely on space-less languages like Japanese, Chinese, and Thai, and <code>text.length</code> splits multi-codepoint emojis like the family glyph (👨‍👩‍👧‍👦) into 11 UTF-16 code units. KaruviLab uses the browser's built-in <code>Intl.Segmenter</code> API across <code>word</code>, <code>grapheme</code>, and <code>sentence</code> granularities so multilingual text and modern emojis count accurately on your device with zero uploads.</p>
`,
  howTo: [
    "Type or paste prose into Input Text, or drag a local .txt or .docx file (up to 2MB) onto the upload panel.",
    "Watch Words, Characters, No Spaces, Sentences, Paragraphs, and Reading Time metric cards update instantly.",
    "Verify multi-language documents or emoji-heavy social posts without manual length adjustments.",
    "Refine copy until target SEO, essay, or character-limit goals are met cleanly offline.",
  ],
  examples: [
    {
      label: "Verify Blog Post Length & Reading Time",
      input: "1,000-word technical draft (~200 WPM reading pace)",
      output: "Words: 1000, Reading Time: 5m 0s",
      description: "Computes exact reading estimates at 200 words per minute.",
    },
    {
      label: "Count Compound Emoji Characters Accurately",
      input: "Family emoji 👨‍👩‍👧‍👦",
      output: "Characters: 1 (grapheme cluster), Words: 0",
      description: "Intl.Segmenter prevents ZWJ emojis from counting as 11 characters.",
    },
    {
      label: "Count Uploaded .docx Essay Privately",
      input: "Drop thesis-draft.docx (650 KB) into Upload File",
      output: "Extracted text analyzed completely in local Web Worker memory",
      description: "Checks full document counts without uploading drafts to cloud tools.",
    },
  ],
  faq: [
    {
      question: "How is Reading Time calculated?",
      answer: "Reading Time divides counted words by the standard adult silent reading average of 200 words per minute (WPM).",
    },
    {
      question: "Are my pasted drafts or dropped DOCX files uploaded anywhere?",
      answer: "No. Text counting and DOCX extraction run 100% inside local browser workers and browser memory.",
    },
    {
      question: "How are emojis and Japanese/Chinese text counted?",
      answer: "Word Counter uses Intl.Segmenter to group ZWJ emoji graphemes accurately into single visual characters and segment words in languages without spaces.",
    },
    {
      question: "Does it show character count both with and without spaces?",
      answer: "Yes. Separate Characters and No Spaces metric cards update continuously side by side.",
    },
    {
      question: "What local file formats can I drop to inspect counts?",
      answer: "You can drop .txt plain-text files and .docx Word files up to 2MB.",
    },
  ],
  useCases: [
    "Hitting exact 120–160 character SEO meta description and essay word targets.",
    "Inspecting .docx draft lengths privately offline before client submission.",
    "Counting multi-language UX copy containing CJK scripts or modern emojis.",
  ],
  commonErrors: [
    {
      error: "Rejected File Over 2MB",
      fix: "Keep .txt or .docx uploads under 2MB—for larger documents, paste relevant sections directly into the text box.",
    },
  ],
  alternatives: ["Text Case Converter", "Text Sorter & Deduplicator", "Grammar Checker"],
};
