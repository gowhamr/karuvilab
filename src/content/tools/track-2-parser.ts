import { ToolContent } from '../../registry/types';

export const track2Parser: ToolContent = {
  detailedDescription: `
<p>The <strong>Track 2 Parser</strong> decodes magnetic stripe Track 2 strings formatted under the <strong>ISO/IEC 7813</strong> payment card specification directly inside your browser. Designed for payment terminal engineers, EMV test-harness developers, and ISO 8583 integrators, it extracts key fields instantly without transmitting cardholder test vectors to any server.</p>

<h3>ISO 7813 Track 2 Structure</h3>
<p>A Track 2 string starts with an optional semicolon start sentinel (<code>;</code>), followed by the Primary Account Number (PAN), field separator (<code>=</code> or <code>D</code>), 4-digit expiry (<code>YYMM</code>), 3-digit Service Code, variable Discretionary Data, an optional question-mark end sentinel (<code>?</code>), and a trailing Longitudinal Redundancy Check (LRC) character.</p>

<p>When discretionary data contains 8 or more digits, the parser also splits out PVKI, PVV, and CVV offsets while verifying the 5-bit XOR LRC check character when supplied after <code>?</code>.</p>
`,
  howTo: [
    "Paste a raw or synthetic Track 2 payment string (such as ;4000000000000000=2512101000000000000?5).",
    "Review the decoded JSON output automatically updated inside the Parsed Track 2 Fields panel.",
    "Inspect the extracted PAN, separator character, YYYY-MM expiration date, 3-digit Service Code, and discretionary offsets.",
    "Check the LRC block when an end sentinel and check character follow '?' to confirm parity match.",
  ],
  examples: [
    {
      label: "Decode Synthetic Visa Test Track 2 with LRC",
      input: ";4000000000000000=2512101000000000000?5",
      output: "PAN: 4000000000000000, Expiry: 2025-12, Service Code: 101, Discretionary PVKI/PVV/CVV fields + LRC verification",
      description: "Breaks down synthetic terminal test vectors without touching remote APIs.",
    },
    {
      label: "Parse Bare Track 2 Without Start/End Sentinels",
      input: "4111111111111111=280520112345678",
      output: "PAN: 4111111111111111, Expiry: 2028-05, Service Code: 201",
      description: "Handles raw Track 2 strings extracted from ISO 8583 DE35 directly.",
    },
    {
      label: "Track 2 Ending in '?' Without Trailing LRC",
      input: ";4000000000000000=2512101000000000000?",
      output: "Complete discretionary digits preserved intact without truncating the final character",
      description: "Safely strips the end sentinel without corrupting the last discretionary digit.",
    },
  ],
  faq: [
    {
      question: "Should I paste real customer payment card tracks here?",
      answer: "No. Even though parsing happens 100% locally in your browser without network requests, PCI-DSS workflows require using synthetic EMV/BIN test vectors rather than production PAN data.",
    },
    {
      question: "What do = and D separators mean in Track 2?",
      answer: "ASCII Track 2 representations usually use '=', whereas BCD hex-packed EMV Tag 57 Track 2 Equivalent Data replaces '=' with hex 'D'. Both are supported.",
    },
    {
      question: "How does the 3-digit Service Code classify a card?",
      answer: "Digit 1 defines interchange rules (1/2 = international, 5/6 = national), digit 2 covers authorization processing, and digit 3 defines permitted services and PIN requirements.",
    },
    {
      question: "How is the LRC character validated?",
      answer: "When '?' is followed by a trailing LRC byte, the parser computes the ISO 7813 low-nibble XOR checksum across preceding characters up to '?' and compares it to the supplied character.",
    },
    {
      question: "Are decoded payloads stored or logged?",
      answer: "Never. Everything runs synchronously in browser memory and clears immediately on refresh.",
    },
  ],
  useCases: [
    "Verifying ISO 8583 Data Element 35 payloads inside payment switch test fixtures.",
    "Validating synthetic test card expiry, service codes, and LRC parity offline.",
    "Inspecting EMV Tag 57 D-delimited Track 2 strings cleanly during terminal QA.",
  ],
  commonErrors: [
    {
      error: "Invalid Track 2 format message",
      fix: "Confirm the payload includes PAN (1–19 digits), '=' or 'D' separator, 4-digit YYMM date, and 3-digit Service Code.",
    },
  ],
  alternatives: ["ISO 8583 Parser", "TLV Parser", "Luhn Validator"],
};
