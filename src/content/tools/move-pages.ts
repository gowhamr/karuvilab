import { ToolContent } from '../../registry/types';

export const movePages: ToolContent = {
  detailedDescription: `
The **Move PDF Pages** tool is a privacy-first utility designed to run entirely in your browser.

Drag and drop to move pages around in your PDF document..

In line with KaruviLab's strict privacy policy, all processing happens locally on your device. Your data is never uploaded to external servers, ensuring maximum security and speed.
`,
  howTo: [
    "**Step 1:** Drop or select a PDF file from your device.",
    "**Step 2:** Drag and drop page thumbnails to move pages into their new positions (or rotate/delete pages as needed).",
    "**Step 3:** Click 'Move PDF Pages' to rebuild the PDF page order locally in a Web Worker.",
    "**Step 4:** Download the reordered PDF to your device."
  ],
  faq: [
    {
      question: "Is my data uploaded to a server?",
      answer: "No. All processing happens locally in your browser. Your files and text remain on your device, ensuring total privacy."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes! Because it relies on browser-native APIs and WebAssembly/Web Workers, it functions perfectly even without an active internet connection once loaded."
    }
  ]
};
