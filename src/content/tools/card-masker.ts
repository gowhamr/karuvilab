import { ToolContent } from '../../registry/types';

export const cardMasker: ToolContent = {
  detailedDescription: `
The **Card Masker** tool is a privacy-first utility designed to run entirely in your browser.

Mask Luhn-valid payment card numbers (PANs) automatically to safely display and store logs or financial text.

In line with KaruviLab's strict privacy policy, all processing happens locally on your device. Your data is never uploaded to external servers, ensuring maximum security and speed.
`,
  howTo: [
    "**Step 1:** Paste raw text or application logs containing card numbers into the input box.",
    "**Step 2:** Configure how many leading (First) and trailing (Last) digits to keep visible.",
    "**Step 3:** The tool validates candidate 13–19 digit sequences with the Luhn check and masks only valid PANs.",
    "**Step 4:** Copy the sanitized output safely."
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
