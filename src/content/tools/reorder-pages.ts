import { ToolContent } from '../../registry/types';

export const reorderPages: ToolContent = {
  detailedDescription: `
<p>The <strong>Reorder PDF Pages</strong> tool provides an interactive thumbnail grid where you can drag and drop PDF pages into any sequence, rotate sideways sheets, remove extras, and export a freshly ordered PDF directly in your browser.</p>

<p>Instead of flattening pages into lossy images, the background Web Worker reorganizes the PDF's internal page references cleanly via <code>pdf-lib</code>, preserving sharp fonts, selectable text, and vector artwork without uploading your files anywhere.</p>
`,
  howTo: [
    "Upload a PDF file to render an interactive thumbnail for every page.",
    "Drag any page card to its target position using pointer drag or keyboard Space + Arrow keys.",
    "Hover or focus individual cards to rotate or delete pages if needed, or click Reverse Order to flip the sequence.",
    "Click Reorder PDF Pages to export the reorganized PDF straight to your device.",
  ],
  examples: [
    {
      label: "Move Executive Summary to Page 1",
      input: "Report PDF with summary trapped on page 4",
      output: "Reordered PDF placing page 4 at position 1 cleanly",
      description: "Restructures scanned or merged packets in seconds.",
    },
    {
      label: "Fix Out-of-Order Duplex Scans",
      input: "6-page scanned packet arranged [1, 3, 2, 4, 6, 5]",
      output: "Correct sequential 1–6 reading order",
      description: "Realigns mismatched scanner feed batches visually.",
    },
    {
      label: "Swap Slide Deck Sequence",
      input: "10-slide PDF deck after last-minute agenda changes",
      output: "Updated PDF matching the final presentation order",
      description: "Adjusts PDF exports without reopening desktop slide editors.",
    },
  ],
  faq: [
    {
      question: "Are my PDF pages re-encoded or compressed when reordering?",
      answer: "No. Page objects are copied losslessly into the new page sequence without reducing resolution or breaking selectable text.",
    },
    {
      question: "Can I reorder pages using only a keyboard?",
      answer: "Yes. Focus any page card, press Space to pick it up, use Arrow keys to move it, and press Space again to drop it.",
    },
    {
      question: "Does this tool upload files to any server?",
      answer: "No. Thumbnail rendering and worker serialization stay 100% private in browser memory.",
    },
    {
      question: "Can I also rotate or remove a page while reordering?",
      answer: "Yes. Focus or hover any thumbnail card to reveal quick Rotate 90° and Delete actions.",
    },
    {
      question: "Does it work offline?",
      answer: "Yes. Once loaded, you can organize and export PDFs completely offline.",
    },
  ],
  useCases: [
    "Sorting scanned multi-page contracts fed out of order.",
    "Bringing key exhibits or summary pages to the front of a client packet.",
    "Adjusting exported report layouts on devices without desktop PDF software.",
  ],
  commonErrors: [
    {
      error: "Encrypted File Rejected",
      fix: "Decrypt password-protected PDFs before opening them in the page organizer.",
    },
  ],
  alternatives: ["Reverse PDF Pages", "Remove PDF Pages", "Merge PDF"],
};
