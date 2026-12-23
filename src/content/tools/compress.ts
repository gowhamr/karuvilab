import { ToolContent } from '../../registry/types';

export const compress: ToolContent = {
  detailedDescription: `
The **Image Compressor** tool is a privacy-first utility designed to run entirely in your browser.

Compress JPEG, PNG, WebP, and AVIF images in single or batch mode using local Web Worker encoders and adjustable quality settings.

In line with KaruviLab's strict privacy policy, all processing happens locally on your device. Your images are never uploaded to external servers, ensuring maximum security and speed.
`,
  howTo: [
    "**Step 1:** Choose Single or Batch mode and upload your image files.",
    "**Step 2:** Select your target format and adjust compression settings in Simple or Advanced mode.",
    "**Step 3:** Preview the file size savings locally in your browser.",
    "**Step 4:** Download the compressed image or batch results directly to your device."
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
