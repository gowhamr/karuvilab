import { ToolContent } from '../../registry/types';

export const logAnalyzer: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Log File Analyzer parses unstructured server streams and structured JSON application logs directly in a background Web Worker. Running 100% locally in your browser with zero uploads and zero logging telemetry, it extracts severity levels (INFO, WARN, ERROR, FATAL, DEBUG), IPv4 addresses, timestamps, exception class names, and key-value fields so you can pinpoint production incidents quickly without risking PII leakage.</p>

<p>Sharing sensitive stack traces or customer IP addresses with cloud SaaS dashboards introduces serious compliance overhead. Performing initial log triage locally protects confidentiality while giving you immediate visibility:</p>
<ul>
  <li><strong>Web Worker Parsing:</strong> Offloads line-by-line regex and JSON log parsing off the UI thread so even multi-thousand-line pastes keep the interface responsive.</li>
  <li><strong>Severity Counters &amp; Filtering:</strong> Tallies INFO, WARN, ERROR/FATAL, and DEBUG counts at a glance and filters entries by severity or free-text query across raw text and parsed JSON payloads.</li>
  <li><strong>Structured Data Expansion:</strong> Pretty-prints embedded JSON log objects and highlights detected exceptions automatically.</li>
</ul>
`,
  howTo: [
    "Paste your raw server, container, or JSON application logs into the input box (or inspect the built-in sample log stream).",
    "Wait briefly as the background worker classifies log levels, timestamps, IPs, key-value attributes, and exceptions.",
    "Filter entries using the search box or the severity level dropdown (ALL, ERROR, WARN, INFO, DEBUG, FATAL).",
    "Expand View Structured Data on JSON entries and click Copy to copy filtered matching log lines.",
  ],
  faq: [
    {
      question: "What log formats does the Log Analyzer recognize?",
      answer: "It parses both plain-text timestamped server logs (with bracketed or inline INFO/WARN/ERROR/FATAL/DEBUG levels, IPv4 addresses, key=value pairs, and exceptions) and NDJSON/structured JSON log lines.",
    },
    {
      question: "Does parsing large logs freeze my browser tab?",
      answer: "Parsing runs inside a dedicated Web Worker with debounced input updates and abort cancellation if you keep editing, keeping the main UI responsive.",
    },
    {
      question: "Are production logs with IPs or user IDs safe to paste here?",
      answer: "Yes. Nothing is transmitted over the network; all parsing and filtering take place entirely in local browser memory.",
    },
    {
      question: "Can I copy only the filtered error lines?",
      answer: "Yes. Filter by severity (such as ERROR Only) or search term, then use the Copy button in the toolbar to copy only the currently matched raw lines separated by newlines.",
    },
    {
      question: "Does this work offline?",
      answer: "Yes. Once loaded, log parsing works offline without external APIs or telemetry.",
    },
  ],
  useCases: [
    "Triaging application crash logs and isolating NullPointerException or OutOfMemoryError lines.",
    "Filtering JSON access logs by IP address, HTTP route, or status code.",
    "Extracting key=value request attributes cleanly during local debugging.",
    "Sanitizing incident snippets offline before sharing redacted excerpts in issue trackers.",
  ],
  examples: [
    {
      label: "Plain-Text Exception Triage",
      input: "2026-07-05 08:07:05 [ERROR] 10.0.1.10 - Exception in thread \"main\" java.lang.NullPointerException",
      output: "Level: ERROR | Timestamp: 2026-07-05 08:07:05 | IP: 10.0.1.10 | Exception highlighted",
      description: "Automatically tags ERROR severity, extracts timestamp and IP, and flags exception tokens.",
    },
    {
      label: "Structured NDJSON Log Line",
      input: "{\"level\": \"info\", \"ip\": \"192.168.1.10\", \"message\": \"GET /api/v1/health\", \"status\": 200}",
      output: "Level: INFO | Badge: JSON | Expandable pretty-printed JSON payload",
      description: "Recognizes structured JSON payloads and lets you search inside keys and values.",
    },
    {
      label: "FATAL & Key-Value Extraction",
      input: "2026-07-05 08:04:12 [FATAL] 10.0.0.45 - OutOfMemoryError worker-3 pool_id=primary",
      output: "Level: FATAL | IP: 10.0.0.45 | Extracted key=value badges & error highlight",
      description: "Counts critical FATAL entries separately from standard warnings and info lines.",
    },
  ],
  commonErrors: [
    {
      error: "Multi-Line Pretty-Printed JSON Not Matching Single-Line Parser",
      fix: "Format JSON logs as one JSON object per line (NDJSON) for accurate per-entry severity classification and expandable JSON previews.",
    },
    {
      error: "Pasting Redacted/Truncated Logs With Missing Severity Keywords",
      fix: "Lines lacking recognized INFO/WARN/ERROR/FATAL/DEBUG levels appear under UNKNOWN and still remain searchable via text query.",
    },
  ],
  alternatives: ["Regex Tester", "JSON Formatter", "Diff Checker"],
};
