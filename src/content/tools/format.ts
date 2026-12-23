import { ToolContent } from '../../registry/types';

export const format: ToolContent = {
  detailedDescription:
    "A multi-language code formatter supporting JSON, HTML, XML, CSS, SQL, and Markdown. Paste messy code and get cleanly indented, consistently structured output right away. All formatting runs entirely in your browser using lightweight local parsers with zero server uploads.",
  howTo: [
    "Select the language tab (JSON, HTML, XML, CSS, SQL, or Markdown).",
    "Paste your unformatted code into the Input editor.",
    "Review the formatted output and original vs. formatted byte-size metrics immediately.",
    "Copy the formatted output or switch language tabs to format another snippet.",
  ],
  faq: [
    {
      question: "Which languages are supported?",
      answer:
        "The formatter supports JSON, HTML, XML, CSS, SQL, and Markdown, using lightweight browser-native formatting rules.",
    },
    {
      question: "Are my code snippets sent to a server?",
      answer:
        "No. Everything runs locally in your browser memory—no code is uploaded or logged externally.",
    },
    {
      question: "What happens if my JSON has a syntax error?",
      answer:
        "Invalid JSON triggers an inline error alert showing the parse error so you can locate and fix malformed syntax.",
    },
  ],
  useCases: [
    "Cleaning up HTML or XML copied from a CMS or template",
    "Formatting a long SQL query onto readable clause lines",
    "Indenting compact CSS rules before a code review",
    "Pretty-printing minified JSON payloads for debugging",
  ],
  examples: [
    {
      label: "Format SQL",
      input: "select id,name from users where active=1 order by name",
      output: "SELECT id,name\nFROM users\nWHERE active = 1\nORDER BY name",
    },
  ],
  commonErrors: [
    {
      error: "Formatter produces unexpected indentation",
      fix: "Check that you selected the matching language tab. Formatting HTML as CSS (or vice versa) applies the wrong syntax rules.",
    },
    {
      error: "JSON syntax error alert",
      fix: "Ensure keys and strings use double quotes and there are no trailing commas.",
    },
  ],
  alternatives: ["JSON Formatter", "XML Formatter", "SQL Formatter"],
};
