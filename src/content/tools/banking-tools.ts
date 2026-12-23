import { ToolContent } from '../../registry/types';

export const bankingTools: ToolContent = {
  detailedDescription: `
The **Banking Tools** suite provides four client-side financial message parsers inside a unified tabbed workspace: **Core Banking Parser**, **EMV TLV Tree**, **SWIFT MT/MX**, and **Track 2 Parser**.

Developers and payment engineers can inspect ISO 8583 bitmap payloads and XML documents, decode nested BER-TLV hex tags from EMV chip transactions, break down SWIFT FIN (MT) blocks 1–5 and ISO 20022 (MX) XML elements, and extract Track 2 card fields without transmitting sensitive test logs over a network.

Every parser runs synchronously in your browser's JavaScript engine. No trace logs, cardholder test vectors, or message payloads ever leave your device.
`,
  howTo: [
    "Choose one of the four parser tabs: Core Banking Parser, EMV TLV Tree, SWIFT MT/MX, or Track 2 Parser.",
    "Paste your raw ISO 8583 string, XML document, BER-TLV hex payload, SWIFT MT/MX message, or Track 2 data into the input editor.",
    "Review the structured JSON output in the right-hand result panel as it updates.",
    "Copy the formatted JSON output using the copy button in the result panel."
  ],
  faq: [
    {
      question: "Is any financial or payment test data uploaded to a server?",
      answer: "No. All four parsers execute strictly inside your browser. Your logs, hex strings, and XML payloads remain on your device and are never transmitted over the network."
    },
    {
      question: "Which financial message formats are supported?",
      answer: "The suite parses ISO 8583 messages (primary and secondary bitmaps, fields 1–128) and XML documents in Core Banking Parser, BER-TLV hex payloads in EMV TLV Tree, SWIFT FIN MT blocks (1–5) and ISO 20022 MX XML in SWIFT MT/MX, and ISO/IEC 7813 Track 2 strings."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes. Once the page is loaded, all parsing logic runs using standard browser JavaScript and DOM XML parsing APIs without requiring an internet connection."
    },
    {
      question: "Should I paste real production PANs or live customer data?",
      answer: "Even though processing is 100% local to your browser, you should always follow PCI-DSS hygiene and use masked or synthetic test card numbers and dummy account payloads when debugging."
    }
  ],
  useCases: [
    "Decoding ISO 8583 authorization requests and response codes during payment switch integration.",
    "Inspecting nested constructed EMV BER-TLV tags (such as 9F02, 9F26, or 5F2A) from terminal logs.",
    "Comparing SWIFT MT103 FIN blocks against ISO 20022 MX XML payment messages.",
    "Verifying Track 2 PAN, expiration date, and service code fields from test card strings."
  ]
};
