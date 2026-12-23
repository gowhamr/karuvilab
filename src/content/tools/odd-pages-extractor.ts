import { ToolContent } from '../../registry/types';

export const oddPagesExtractor: ToolContent = {
  detailedDescription: `
The **Odd Pages Extractor** tool is a privacy-first utility designed to run entirely in your browser.

Extract only the odd-numbered pages from a PDF document..

In line with KaruviLab's strict privacy policy, all processing happens locally on your device. Your data is never uploaded to external servers, ensuring maximum security and speed.
`,
  howTo: [
    "**Step 1:** Drop or select a PDF file from your device.",
    "**Step 2:** Review the detected total page count and the odd-numbered pages (1, 3, 5, ...) queued for extraction.",
    "**Step 3:** Click 'Extract Odd Pages' to export only the odd pages locally in a Web Worker.",
    "**Step 4:** Download the resulting PDF containing only the odd-numbered pages."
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
