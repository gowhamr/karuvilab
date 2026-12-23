import { ToolContent } from '../../registry/types';

export const pdfPreview: ToolContent = {
  detailedDescription: `
The **Preview PDF** tool is a privacy-first utility designed to run entirely in your browser.

A fast, offline PDF viewer with page-by-page navigation, 50% to 300% zoom controls, and sandboxed canvas rendering.

In line with KaruviLab's strict privacy policy, all rendering happens locally on your device. Your files are never uploaded to external servers, ensuring maximum security and speed.
`,
  howTo: [
    "Drop or select a PDF file from your device.",
    "Navigate between pages using the Previous and Next page controls.",
    "Adjust magnification from 50% to 300% with the Zoom Out and Zoom In buttons.",
    "Download a copy or click Close to unload the document from memory."
  ],
  examples: [
    {
      label: "Inspect Sensitive Financial Statements",
      input: "Local_Bank_Statement.pdf",
      output: "Sandboxed canvas preview with zero network requests",
      description: "Read confidential PDFs safely in-browser without uploading them to cloud viewers."
    },
    {
      label: "Zoom Into Dense Architectural Diagrams",
      input: "Floorplan_Draft.pdf zoomed to 250%",
      output: "Sharp magnified page rendering up to 300%",
      description: "Step through zoom levels to inspect fine labels and dimensions."
    },
    {
      label: "Browse Multi-Page Manuals Offline",
      input: "32-page technical manual PDF",
      output: "Fast page-by-page navigation offline",
      description: "Flip through pages cleanly even without an internet connection."
    }
  ],
  faq: [
    {
      question: "Is my data uploaded to a server?",
      answer: "No. All rendering happens locally in your browser. Your files remain on your device, ensuring total privacy."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes. Because it relies on browser-native canvas APIs and the local PDF.js worker, it works offline once loaded."
    },
    {
      question: "What zoom range is supported?",
      answer: "You can zoom smoothly in 25% increments from 50% up to 300%."
    },
    {
      question: "Does closing the PDF free browser memory?",
      answer: "Yes. Clicking Close destroys the active PDF.js document instance and clears the selected file state."
    },
    {
      question: "Can I edit or annotate the PDF in Preview PDF?",
      answer: "Preview PDF is a read-only viewer. To add text, highlights, shapes, or signatures, open the PDF Editor tool."
    }
  ]
};
