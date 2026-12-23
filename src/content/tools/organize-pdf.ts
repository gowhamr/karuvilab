import { ToolContent } from '../../registry/types';

export const organizePdf: ToolContent = {
  detailedDescription: `
The **Organize PDF** tool is a privacy-first utility designed to run entirely in your browser.

Sort, reorder, rotate, and remove pages in your PDF document visually before exporting an updated file.

In line with KaruviLab's strict privacy policy, all processing happens locally on your device using Web Workers and pdf-lib. Your documents are never uploaded to external servers, ensuring maximum security and speed.
`,
  howTo: [
    "Drop or select a PDF document from your device.",
    "Drag and drop page thumbnails to reorder them into your desired sequence.",
    "Use the on-card controls to rotate pages 90 degrees or remove unwanted pages.",
    "Click Save & Download to generate and download your reorganized PDF locally."
  ],
  examples: [
    {
      label: "Fix Scanned Packet Order",
      input: "4-page scanned PDF with pages 2 and 3 swapped",
      output: "Reordered 4-page PDF with sequential page flow",
      description: "Drag page thumbnails into the correct order and export without re-scanning."
    },
    {
      label: "Remove Cover Sheet and Rotate Landscape Page",
      input: "12-page report with a blank cover and sideways table on page 5",
      output: "11-page PDF with page 5 rotated upright",
      description: "Delete the unwanted cover page and rotate the sideways chart before sharing."
    },
    {
      label: "Clean Up Multi-Page Invoice",
      input: "6-page PDF containing terms and duplicate summary sheets",
      output: "3-page focused PDF with only the required billing pages",
      description: "Strip extra pages locally on your device without uploading financial documents."
    }
  ],
  faq: [
    {
      question: "Is my data uploaded to a server?",
      answer: "No. All processing happens locally in your browser. Your files remain on your device, ensuring total privacy."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes. Because it relies on browser-native APIs and Web Workers, it functions offline once the page is loaded."
    },
    {
      question: "Can I rotate individual pages while reordering?",
      answer: "Yes. Each page card provides a rotate action that rotates that specific page clockwise in 90-degree increments."
    },
    {
      question: "Does deleting a page modify my original PDF file?",
      answer: "No. Your original file on disk is never modified; the tool creates and downloads a brand-new PDF with your changes."
    },
    {
      question: "Are text quality and vector graphics preserved?",
      answer: "Yes. Pages are copied structurally using pdf-lib rather than rasterized, preserving selectable text and crisp vector shapes."
    }
  ]
};
