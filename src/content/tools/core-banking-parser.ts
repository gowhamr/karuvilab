import { ToolContent } from '../../registry/types';

export const coreBankingParser: ToolContent = {
  detailedDescription: `
The **Core Banking Parser** decodes raw ISO 8583 financial transaction messages and core banking trace logs into structured JSON directly inside your browser.

It extracts the 4-character Message Type Indicator (MTI), resolves primary (16-hex) and secondary (32-hex) bitmaps, and parses standard ISO 8583:1987 / 1993 fields (1–128) including fixed-width, LLVAR, and LLLVAR data elements, processing codes, formatted amounts, and response codes.

All parsing runs locally in memory with zero server uploads, keeping sensitive test logs on your machine.
`,
  howTo: [
    "Paste an ISO 8583 message or core banking trace string (starting with the 4-digit MTI and hex bitmap) into the input editor.",
    "The parser automatically extracts the MTI, bitmap hex, and present data elements.",
    "Inspect the decoded field numbers, names, values, and contextual descriptions in the JSON output panel.",
    "Copy the structured JSON result for debugging or integration documentation."
  ],
  faq: [
    {
      question: "Which ISO 8583 bitmap formats are supported?",
      answer: "Both primary 64-bit bitmaps (16 hex characters) and extended secondary 128-bit bitmaps (32 hex characters when bit 1 is set) are supported."
    },
    {
      question: "Are my core banking trace logs sent to a server?",
      answer: "No. All message parsing runs locally in your browser's JavaScript runtime and nothing is uploaded or logged externally."
    },
    {
      question: "What field types does the parser handle?",
      answer: "The parser handles FIXED, LLVAR (2-digit length prefix), and LLLVAR (3-digit length prefix) fields across standard ISO 8583 fields 1 through 128."
    },
    {
      question: "Is there an input size limit?",
      answer: "Inputs are capped at 100KB to keep in-browser parsing responsive."
    }
  ],
  useCases: [
    "Debugging payment switch authorization requests (0100/0110) and financial messages (0200/0210).",
    "Inspecting ISO 8583 response codes (Field 39) and processing codes (Field 3) during test runs.",
    "Converting fixed-width and variable-length mainframe payloads into readable JSON for QA teams."
  ]
};
