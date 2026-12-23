import { ToolContent } from '../../registry/types';

export const marginAdjustment: ToolContent = {
  detailedDescription: `
The **Margin Adjustment** tool is a privacy-first utility designed to run entirely in your browser.

Adjust margins of PDF pages.

In line with KaruviLab's strict privacy policy, all processing happens locally on your device. Your data is never uploaded to external servers, ensuring maximum security and speed.
`,
  howTo: [
    "**Step 1:** Drop or select a PDF file from your device.",
    "**Step 2:** Enter Top, Right, Bottom, and Left margin values in points (pt).",
    "**Step 3:** Click 'Adjust Margins' to expand each page's canvas locally in a Web Worker.",
    "**Step 4:** Download the updated PDF with your new margins applied."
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
