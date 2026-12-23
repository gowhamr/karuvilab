import { ToolContent } from '../../registry/types';

export const xmlFormatter: ToolContent = {
  detailedDescription: `
<p>The <strong>XML Formatter &amp; Validator</strong> parses, formats, minifies, and validates XML payloads locally inside your browser using native <code>DOMParser</code> and <code>XMLSerializer</code> APIs. It inspects element count, attributes, maximum nesting depth, and minified byte savings while reporting malformed-syntax diagnostics cleanly.</p>

<h3>Enterprise XML Safety (XXE Prevention)</h3>
<p>Enterprise SOAP envelopes, SAML SSO assertions, SVG vectors, and ISO 20022 financial messages still depend heavily on XML. On backend services, XML parsers must always disable external entity resolution to block <strong>XXE (XML External Entity)</strong> file-disclosure attacks. Running formatting and syntax inspection inside your browser sandbox keeps staging secrets completely off remote servers.</p>
`,
  howTo: [
    "Choose Format, Minify, or Validate mode across the top workspace tabs.",
    "Paste raw XML (up to 5MB) into the Input XML editor.",
    "If formatting, select 2 Spaces, 4 Spaces, or real Tab indentation.",
    "Inspect structured element/attribute/depth statistics, copy formatted output, or download .xml directly.",
  ],
  examples: [
    {
      label: "Prettify Minified SOAP / API XML",
      input: "<users><user id=\"1\"><name>Ada</name></user></users> (4 Spaces)",
      output: "Clean nested indentation while preserving inline element values and zero literal '\\t' escapes",
      description: "Reformats compressed wire XML cleanly for code review.",
    },
    {
      label: "Minify SVG or XML Payload",
      input: "Indented multi-line XML -> Minify mode",
      output: "Compact single-line XML alongside percentage size savings",
      description: "Strips inter-tag whitespace before embedding XML assets.",
    },
    {
      label: "Validate Malformed Closing Tags",
      input: "<root><item>Test</wrong></root> -> Validate mode",
      output: "Explicit Parsing Error alert highlighting syntax mismatch details",
      description: "Catches mismatched or unclosed tags immediately offline.",
    },
  ],
  faq: [
    {
      question: "Does this XML Formatter process data on external servers?",
      answer: "No. DOM parsing, indentation, minification, and download happen 100% in your browser memory.",
    },
    {
      question: "Can it execute external XXE file-read attacks?",
      answer: "No. Browsers run DOMParser in an isolated sandbox without filesystem access or external entity fetching.",
    },
    {
      question: "Are real tab characters used when I select Tab indentation?",
      answer: "Yes. Selecting Tab indents lines with real tab characters rather than literal backslash-t sequences.",
    },
    {
      question: "Why use CDATA blocks in XML?",
      answer: "Wrapping snippets containing '<' or '&' inside <![CDATA[...]]> prevents XML parsers from misinterpreting text content as markup tags.",
    },
    {
      question: "What maximum XML payload size is allowed?",
      answer: "Up to 5MB of XML text is accepted cleanly in the editor.",
    },
  ],
  useCases: [
    "Formatting dense SAML 2.0 XML responses and SOAP payloads during incident triage.",
    "Minifying verbose XML exports while verifying structure stays valid.",
    "Checking nesting depth and element counts on SVG or config manifests.",
  ],
  commonErrors: [
    {
      error: "Unescaped '&' Inside Element Text",
      fix: "Replace bare ampersands with &amp; (or wrap HTML/text blocks in CDATA) so XML remains well-formed.",
    },
  ],
  alternatives: ["JSON Formatter", "YAML ↔ JSON Converter", "SWIFT MT & MX Parser"],
};
