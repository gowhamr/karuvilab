import { ToolContent } from '../../registry/types';

export const pdfCompare: ToolContent = {
  detailedDescription: `
The **Compare PDFs** tool is a privacy-first utility designed to run entirely in your browser.

Extract and compare text between two PDF files in split side-by-side or unified diff view, with optional whitespace ignoring and character-level highlights.

In line with KaruviLab's strict privacy policy, all text extraction and diff computation happen locally on your device via Web Workers. Your documents are never uploaded to external servers.
`,
  howTo: [
    "Drop or select the Original PDF in the left upload zone.",
    "Drop or select the Modified PDF in the right upload zone.",
    "Switch between Split and Unified diff views, or toggle Ignore Whitespace and Char-level Diff.",
    "Review added, removed, and unchanged lines, or copy the unified diff output to your clipboard."
  ],
  examples: [
    {
      label: "Contract Revision Review",
      input: "Original_MSA_v1.pdf vs Revised_MSA_v2.pdf",
      output: "+4 added lines, -2 removed lines with character highlights",
      description: "Pinpoint exact clause edits and changed figures between two contract drafts."
    },
    {
      label: "Ignore Formatting Whitespace",
      input: "Two exports of the same spec with altered line spacing",
      output: "Clean diff focusing solely on text content changes",
      description: "Enable Ignore Whitespace to filter out spacing noise during review."
    },
    {
      label: "Export Unified Patch Summary",
      input: "Policy_2025.pdf vs Policy_2026.pdf",
      output: "Unified diff text copied with +/- line markers",
      description: "Copy the unified diff output to share change notes in an email or ticket."
    }
  ],
  faq: [
    {
      question: "Is my data uploaded to a server?",
      answer: "No. All PDF text extraction and diff calculations happen locally in your browser. Your files remain on your device."
    },
    {
      question: "Does this tool compare visual layout or scanned images?",
      answer: "No. This tool extracts and compares embedded text streams between PDFs. Scanned image-only PDFs without an OCR text layer will not produce text diffs."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes. Because it runs in local Web Workers, it works offline once the page is loaded."
    },
    {
      question: "What is the difference between Split and Unified view?",
      answer: "Split view displays the original and modified lines side by side, while Unified view interleaves additions and deletions in a single column."
    },
    {
      question: "Can I copy the comparison results?",
      answer: "Yes. Click Copy Unified Diff to copy the full +/- text diff directly to your clipboard."
    }
  ]
};
