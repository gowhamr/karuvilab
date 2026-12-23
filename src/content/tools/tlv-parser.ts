import { ToolContent } from '../../registry/types';

export const tlvParser: ToolContent = {
  detailedDescription: `
<p>The KaruviLab EMV BER-TLV Parser decodes compact hexadecimal EMV smart-card, NFC contactless, and payment-terminal payloads into structured Tag-Length-Value (TLV) JSON trees right in your browser. Operating 100% client-side with zero network requests or logging telemetry, it handles multi-byte tags, constructed template recursion, and BER length octets safely offline so payments engineers can inspect real card-terminal exchanges without leaking cardholder data.</p>

<p>Payment protocols such as EMV Contact/Contactless and ISO 8583 DE55 pack dozens of authorization parameters into dense byte streams:</p>
<ul>
  <li><strong>EMV Tag Lookup &amp; Hex Stripping:</strong> Strips whitespace and delimiters cleanly while decoding common payment tags such as <code>9F02</code> (Authorised Amount), <code>9F26</code> (Application Cryptogram), <code>9F36</code> (ATC), and constructed templates like <code>6F</code> / <code>A5</code>.</li>
  <li><strong>Recursive BER-TLV Decoding:</strong> Distinguishes primitive leaf tags from constructed parent templates automatically and outputs readable JSON trees.</li>
  <li><strong>Confidentiality Preserving:</strong> Keeps PAN/Track 2/EMV DE55 test traces exclusively in local browser RAM.</li>
</ul>
`,
  howTo: [
    "Paste an EMV BER-TLV hexadecimal payload (such as ISO 8583 Field 55 or terminal APDU response bytes) into the input box.",
    "Leave whitespace or separators in place if desired—the parser automatically normalizes non-hex characters cleanly.",
    "Click Parse TLV Data Stream to decode tags, byte lengths, raw hex values, and nested constructed templates.",
    "Inspect or copy the resulting structured JSON output for payment debugging.",
  ],
  faq: [
    {
      question: "What does BER-TLV stand for in EMV payments?",
      answer: "BER-TLV stands for Basic Encoding Rules — Tag-Length-Value, the ASN.1 binary framing format EMV chip cards and POS terminals use to pack variable-length data objects.",
    },
    {
      question: "Which EMV tags appear most often in DE55 authorization streams?",
      answer: "Common tags include 9F02 (Authorised Amount), 9F26 (Application Cryptogram), 9F27 (Cryptogram Info), 9F36 (Application Transaction Counter), 9F37 (Unpredictable Number), 5F2A (Currency Code), and 82 (AIP).",
    },
    {
      question: "How does the parser handle 2-byte vs 1-byte tags like 9F02 vs 9A?",
      answer: "Per ISO/IEC 7816 and EMV Book 3, if bits 5–1 of the first tag byte are all 1s (such as 0x9F or 0x5F), subsequent tag octets follow until the high bit clears.",
    },
    {
      question: "Does it support whitespace or colons inside hex logs?",
      answer: "Yes. Spaces, colons, and line breaks are stripped automatically before BER-TLV parsing.",
    },
    {
      question: "Are ISO 8583 Field 55 payment payloads sent anywhere?",
      answer: "No. Decoding runs strictly offline inside your browser tab with zero remote logging.",
    },
  ],
  useCases: [
    "Inspecting ISO 8583 Data Element 55 (ICC chip data) in payment gateway logs.",
    "Debugging contactless NFC APDU SELECT / GPO FCI template responses (6F / A5).",
    "Checking Terminal Country Code (9F1A) and Transaction Currency Code (5F2A) encoding.",
    "Teaching EMV BER tag bitmasks (constructed bit 6 and subsequent-tag extension bits 5–1).",
  ],
  examples: [
    {
      label: "Default DE55 Sample Stream",
      input: "9F02060000000010009F03060000000000009F1A0208409F2608123456789ABCDEF09F36020015",
      output: "Decoded JSON array with tags 9F02, 9F03, 9F1A, 9F26, and 9F36 and byte values",
      description: "Breaks down a standard chip authorization payload into readable fields.",
    },
    {
      label: "Constructed FCI Template",
      input: "6F1A8407A0000000031010A50F500A56495341204445424954",
      output: "Nested tag 6F containing leaf 84 (DF Name) and constructed A5 template",
      description: "Demonstrates recursive decoding of nested EMV container tags.",
    },
    {
      label: "Colon-Delimited Terminal Dump",
      input: "9A:03:26:12:21 9C:01:00",
      output: "Normalizes colons/spaces cleanly and parses tags 9A (Date) and 9C (Tx Type)",
      description: "Accepts formatted log dumps directly without manual cleanup.",
    },
  ],
  commonErrors: [
    {
      error: "Odd Number of Hex Nibbles (Truncated Byte Stream)",
      fix: "Each octet requires two hex digits (0–9, A–F). Ensure your copied trace isn't clipped mid-byte.",
    },
    {
      error: "Truncated Value Length Extending Beyond Remaining Buffer",
      fix: "Verify the entire TLV payload was extracted; if a length byte specifies 8 bytes but only 4 remain, parsing fails safely.",
    },
  ],
  alternatives: ["Track 2 Parser", "Base64 Converter", "Hash Generator"],
};
