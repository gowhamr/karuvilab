import { ToolContent } from '../../registry/types';

export const swiftMtMx: ToolContent = {
  detailedDescription: `
<p>The <strong>SWIFT MT &amp; MX Parser</strong> inspects international interbank messaging structures—covering both legacy <strong>SWIFT MT (FIN)</strong> blocks (such as MT103 credit transfers) and modern <strong>ISO 20022 MX</strong> XML payloads—locally inside your browser.</p>

<h3>From Legacy MT FIN Blocks to ISO 20022 MX XML</h3>
<p>The SWIFT messaging network transmits authenticated ledger instructions between financial institutions rather than moving physical funds. Legacy FIN MT payloads wrap fields across numbered blocks (<code>{1:...}</code> Basic Header, <code>{2:...}</code> Application Header, <code>{3:...}</code> UETR/MUR user references, and <code>{4:...}</code> tagged payment fields such as <code>:32A:</code> value date/currency/amount, <code>:50K:</code> ordering customer, and <code>:59:</code> beneficiary). As global clearing systems migrate to ISO 20022 MX XML, structured tags like <code>&lt;MsgId&gt;</code>, <code>&lt;Dbtr&gt;</code>, <code>&lt;Cdtr&gt;</code>, and <code>&lt;IntrBkSttlmAmt&gt;</code> replace brittle positional substrings.</p>

<p>Because real bank wires carry strict compliance and confidentiality obligations (exemplified historically by endpoint credential compromises like the USD 81 million 2016 central-bank breach), testing redacted samples 100% locally in browser memory eliminates third-party logging exposure.</p>
`,
  howTo: [
    "Paste a SWIFT MTFIN block payload starting with {1:...} or an ISO 20022 MX XML message starting with <.",
    "Let the parser auto-detect MT vs. MX XML automatically from the input structure.",
    "Inspect the formatted JSON breakdown across Basic Header, Application Header, UETR Block 3, tagged Block 4 fields, or XML party nodes.",
    "Copy the parsed JSON output directly for settlement debugging or integration test verification.",
  ],
  examples: [
    {
      label: "Decode MT103 Customer Credit Transfer",
      input: "{1:F01BANKBEBBAXXX2222123456}{2:I100BANKBEBBXXXXN}{4:\\n:20:REF123456\\n:32A:260711USD15000,00\\n:50K:JOHN DOE\\n:59:JANE DOE\\n-}",
      output: "JSON breakdown of Block 1 LT Address, Block 2 Direction/Type, and Block 4 tags (:20:, :32A:, :50K:, :59:)",
      description: "Extracts value dates, currencies, amounts, and parties cleanly.",
    },
    {
      label: "Extract UETR from SWIFT Block 3",
      input: "MT103 payload containing {3:{121:eb6305c9-1f7f-49b0-9c4c-1234567890ab}}",
      output: "Block 3 maps tag 121 cleanly to End-to-End Transaction ID (UETR)",
      description: "Surfaces SWIFT gpi tracking identifiers instantly.",
    },
    {
      label: "Parse ISO 20022 pacs.008 MX XML",
      input: "<Document><FIToFICstmrCdtTrf><GrpHdr><MsgId>MSG-01</MsgId></GrpHdr>...</FIToFICstmrCdtTrf></Document>",
      output: "Structured JSON identifying MX root node, Message ID, Debtor, Creditor, and Settlement Amount/Currency",
      description: "Auto-switches to DOMParser XML inspection cleanly without manual mode toggling.",
    },
  ],
  faq: [
    {
      question: "Does this parser support both legacy MT and ISO 20022 MX messages?",
      answer: "Yes. Inputs starting with < are parsed as ISO 20022 MX XML via DOMParser, while braced {1:...} payloads are decoded as SWIFT FIN MT blocks.",
    },
    {
      question: "Are my SWIFT payloads transmitted to any external server?",
      answer: "No. Message decoding executes completely inside browser memory. Still redact live customer names and real IBANs before debugging in any browser.",
    },
    {
      question: "What common Block 4 MT tags are labeled automatically?",
      answer: "Common tags including :20: Reference, :21:, :25:, :30:, :32A: Date/Currency/Amount, :50A:/:50K: Ordering Customer, :59: Beneficiary, :70: Remittance Info, :71A: Charges, and :72: Sender/Receiver Info.",
    },
    {
      question: "Why does MX XML use tags like <IntrBkSttlmAmt Ccy=\"USD\">?",
      answer: "Explicit XML attributes and schema validation prevent fixed-width truncation errors common in legacy FIN text blocks.",
    },
    {
      question: "Does this tool modify or validate digital MAC signatures?",
      answer: "No. It inspects message structure and extracts human-readable fields without verifying live SWIFTnet Block 5 cryptographic keys.",
    },
  ],
  useCases: [
    "Inspecting redacted payment gateway test fixtures during ISO 20022 migrations.",
    "Checking UETR and MT tag mapping quickly without desktop banking terminals.",
    "Verifying structured XML party and amount extraction during QA regression checks.",
  ],
  commonErrors: [
    {
      error: "Missing Closing '-}' Block 4 Marker",
      fix: "Ensure MT Block 4 terminates cleanly with '-}' so multi-line Block 4 fields parse reliably.",
    },
  ],
  alternatives: ["ISO 8583 Parser", "Track 2 Parser", "XML Formatter"],
};
