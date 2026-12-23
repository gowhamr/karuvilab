import { ToolContent } from '../../registry/types';

export const duplicatePages: ToolContent = {
  detailedDescription: `
The **Duplicate PDF Pages** tool lets you clone individual pages or replicate an entire PDF sequence directly inside your browser without uploading files.

Whether you need multiple copies of a signature sheet, a repeatable form template, or extra divider pages inside a packet, every duplicated page is inserted cleanly in order and re-packaged off the main thread in a Web Worker using \`pdf-lib\`.

All thumbnail rendering, page cloning, and PDF export run locally in your browser memory, keeping contracts, tax forms, and internal documents private.
`,
  howTo: [
    "**Step 1:** Drop or select a PDF document from your device.",
    "**Step 2:** Click 'Duplicate' on any page card to insert a copy right after it, or click 'Duplicate All' to double every page.",
    "**Step 3:** Review the live page count and remove any unwanted copies before exporting.",
    "**Step 4:** Click 'Export Duplicated PDF' to build and download the new PDF locally."
  ],
  faq: [
    {
      question: "Are my PDF files uploaded to a server?",
      answer: "No. Page thumbnails, cloning, and PDF export all run locally in your browser with zero server uploads."
    },
    {
      question: "Can I duplicate the same page multiple times?",
      answer: "Yes. Each click on 'Duplicate' inserts another copy of that page into the output sequence, and you can delete individual copies anytime."
    },
    {
      question: "Does duplicating a page keep links and formatting sharp?",
      answer: "Yes. Pages are copied structurally at the PDF object level using pdf-lib rather than rasterized, preserving vector text and resolution."
    },
    {
      question: "Can I rotate duplicated pages before exporting?",
      answer: "Yes. Each page card includes a 90-degree clockwise rotate button so copies can be oriented independently."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes. Once loaded, duplicating and exporting PDF pages works offline."
    }
  ],
  useCases: [
    "Repeating a blank form or sign-off sheet multiple times inside a single packet",
    "Creating multi-copy printable handouts or ticket templates in one PDF",
    "Inserting duplicate divider or cover pages at specific positions"
  ],
  examples: [
    { label: "Repeat Form Sheet", input: "2-page PDF (Instructions + Blank Form)", output: "5-page PDF (Instructions + 4 copies of Blank Form)", description: "Clicks Duplicate three times on Page 2 before exporting." },
    { label: "Double-Copy Handout", input: "3-page workshop worksheet", output: "6-page PDF with every page duplicated", description: "Uses 'Duplicate All' to print two sets in a single job." },
    { label: "Clone & Rotate Divider", input: "1-page separator sheet", output: "2-page PDF with rotated second copy", description: "Duplicates Page 1 and rotates the copy 90° clockwise." }
  ]
};
