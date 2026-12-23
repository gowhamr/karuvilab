import { ToolContent } from '../../registry/types';

export const base64urlConverter: ToolContent = {
  detailedDescription: `
The **Base64url Converter** tool is a privacy-first utility designed to run entirely in your browser.

Encode or decode UTF-8 text to URL-safe Base64URL (RFC 4648) format to safely transmit tokens and data in URLs.

In line with KaruviLab's strict privacy policy, all processing happens locally on your device. Your data is never uploaded to external servers, ensuring maximum security and speed.
`,
  howTo: [
    "**Step 1:** Choose **Encode to Base64URL** or **Decode Base64URL**.",
    "**Step 2:** Paste or type your plaintext or Base64URL string into the input box.",
    "**Step 3:** The converted result updates automatically in real time.",
    "**Step 4:** Copy or download the converted result directly to your device."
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
