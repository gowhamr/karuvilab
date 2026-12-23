import { ToolContent } from '../../registry/types';

export const contrastChecker: ToolContent = {
  detailedDescription: `
The **Contrast Checker** calculates the WCAG relative luminance contrast ratio between any foreground text color and background color, giving instant pass/fail feedback for WCAG AA and AAA accessibility thresholds.

Inspect normal body text (4.5:1 AA / 7.0:1 AAA), large bold text (3.0:1 AA / 4.5:1 AAA), and UI component boundaries (3.0:1 AA) in a live preview card before shipping your palette.

All calculations run locally in your browser using the W3C sRGB relative luminance formula, with zero server requests.
`,
  howTo: [
    "Choose a foreground (text) color using the color picker or by typing a 3-digit or 6-digit HEX code.",
    "Choose a background color using the second color picker or HEX input field.",
    "Click the swap button between the two inputs to invert foreground and background colors.",
    "Review the computed contrast ratio, live sample text preview, and WCAG AA/AAA compliance badges."
  ],
  faq: [
    {
      question: "What is the minimum contrast ratio for WCAG AA compliance?",
      answer: "WCAG 2.2 AA requires at least 4.5:1 for normal body text and at least 3.0:1 for large text (18pt+ or 14pt+ bold) and interactive UI components."
    },
    {
      question: "What is the difference between WCAG AA and AAA?",
      answer: "WCAG AA is the baseline accessibility standard for most web applications, whereas WCAG AAA provides enhanced legibility requiring 7.0:1 for normal text and 4.5:1 for large text."
    },
    {
      question: "Does this tool upload my color palette or work offline?",
      answer: "No data leaves your device. All luminance and contrast math runs locally in your browser and works offline once loaded."
    },
    {
      question: "Are 3-digit shorthand HEX colors supported?",
      answer: "Yes. Entering shorthand values like #FFF or #0F0 automatically expands to 6-digit HEX for calculation and preview."
    }
  ],
  useCases: [
    "Verifying button text, badge labels, and form input contrast before deploying design tokens.",
    "Auditing placeholder and disabled state text colors against light or dark surfaces.",
    "Testing brand accent colors for both normal copy and large hero headings."
  ]
};
