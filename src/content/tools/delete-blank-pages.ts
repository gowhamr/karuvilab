import { ToolContent } from '../../registry/types';

export const deleteBlankPages: ToolContent = {
  detailedDescription: `
The **Delete Blank Pages** tool scans your PDF locally in the browser to automatically identify and strip empty pages before exporting a clean PDF.

Instead of manually scrolling through dozens of pages from a duplex scanner or word-processor export, the detector inspects each page's text layer first and then renders a lightweight thumbnail canvas to verify whether any non-white ink or graphics appear on the page.

Because all parsing, thumbnail rendering, and PDF reconstruction run locally inside your browser without uploading files to external servers, confidential contracts, invoices, and scanned archives remain completely private.
`,
  howTo: [
    "**Step 1:** Upload or drop your PDF document into the drop zone.",
    "**Step 2:** Wait a moment while each page is scanned for text items and visible non-white pixels.",
    "**Step 3:** Review the remaining page thumbnails and the detected blank-page summary.",
    "**Step 4:** Click 'Delete Blank Pages' to export and download your cleaned PDF."
  ],
  faq: [
    {
      question: "How does the tool detect blank pages?",
      answer: "It checks whether a page contains any PDF text items. If none are found, it renders a low-resolution preview canvas and inspects pixel values to confirm no visible graphics or scanned ink are present."
    },
    {
      question: "Will pages with scanned images or signatures be treated as blank?",
      answer: "No. Even when a scanned page has no text layer, the pixel check detects non-white marks so scanned content and signatures are preserved."
    },
    {
      question: "Are my PDF files uploaded to any server?",
      answer: "No. All page inspection and PDF export happen locally in your browser memory and Web Workers."
    },
    {
      question: "What happens if no blank pages are detected?",
      answer: "The tool notifies you that no blank pages were found and leaves all original pages intact."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes. Once the page is loaded, blank-page detection and PDF export work offline."
    }
  ],
  useCases: [
    "Cleaning up double-sided (duplex) scans where single-sided sheets created empty back pages",
    "Removing trailing blank pages introduced by spreadsheet or word-processor page breaks",
    "Tidying multi-page fax or archive PDFs before sharing"
  ],
  examples: [
    { label: "Duplex Scanner Export", input: "20-page PDF with 6 blank backsides", output: "14-page cleaned PDF", description: "Automatically detects and removes empty backside scans." },
    { label: "Spreadsheet Print-to-PDF", input: "8-page report with 2 trailing empty pages", output: "6-page compact report", description: "Strips overflow blank pages without altering formatted pages." },
    { label: "Scanned Form Packet", input: "10-page packet with 1 separator blank sheet", output: "9-page form packet", description: "Preserves scanned pages with handwriting while dropping the empty sheet." }
  ]
};
