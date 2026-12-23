import { ToolContent } from '../../registry/types';

export const colorConverter: ToolContent = {
  detailedDescription:
    "Color Converter & Picker translates colors across HEX, RGB, HSL, HSV, CMYK, HEX-A, and GLSL vec3 formats directly in your browser. Pick any shade visually or type values in HEX, RGB, or HSL mode to inspect live WCAG AA and AAA contrast ratios against white and black backgrounds, copy formatted snippets, and share color states via URL or QR code.",
  howTo: [
    "Select a color using the interactive color swatch picker or click a swatch from your recent palette history.",
    "Choose HEX, RGB, or HSL as your input format and enter a value (such as #4F46E5, rgb(79, 70, 229), or hsl(243, 75%, 59%)).",
    "Inspect the automatically converted RGB, HSL, HSV, CMYK, HEX-A, and GLSL vec3 values along with white/black WCAG contrast badges.",
    "Click the copy button beside any format or share the color directly via URL or QR code."
  ],
  faq: [
    {
      question: "Which color formats are supported?",
      answer: "The tool supports HEX, HEX-A, RGB, HSL (Hue, Saturation, Lightness), HSV (Hue, Saturation, Value), CMYK (Cyan, Magenta, Yellow, Black), and GLSL vec3 normalized floats."
    },
    {
      question: "What is CMYK used for?",
      answer: "CMYK is a subtractive color model used for physical printing. Converting RGB screen colors to CMYK percentages helps estimate ink proportions before print production."
    },
    {
      question: "How are the WCAG contrast badges calculated?",
      answer: "Contrast ratios compare the relative luminance of your selected color against pure white (#FFFFFF) and pure black (#000000), checking against WCAG AA (4.5:1) and AAA (7.0:1) thresholds for normal text."
    },
    {
      question: "Are my recent colors stored on a server?",
      answer: "No. Recent color history is saved locally in your browser via IndexedDB, and all conversions run client-side."
    }
  ]
};
