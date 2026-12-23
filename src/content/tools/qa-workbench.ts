import { ToolContent } from '../../registry/types';

export const qaWorkbench: ToolContent = {
  detailedDescription: `
<p>The KaruviLab QA Workbench unifies four essential engineering verification utilities—an interactive browser API Tester, Regex Tester, JSON Formatter &amp; Validator, and Side-by-Side Text Diff Checker—inside a single tabbed workspace. Built with privacy-first local execution and Monaco-backed editors, it lets engineers and QA specialists inspect API responses, debug matching patterns, validate payloads, and compare diffs without switching browser tabs or installing heavyweight desktop suites.</p>

<p>Switching repeatedly between standalone tools slows down triage when reproducing bugs across request payloads and response contracts:</p>
<ul>
  <li><strong>Browser API Tester:</strong> Issue GET, POST, PUT, PATCH, DELETE, OPTIONS, or HEAD requests directly from the browser with customizable JSON headers, syntax-highlighted bodies, status latency timing, and formatted response views.</li>
  <li><strong>Regex Tester:</strong> Experiment with flags, capture groups, and edge-case match strings cleanly offline.</li>
  <li><strong>JSON Formatter:</strong> Validate syntax, inspect nested trees, prettify payloads, and derive TypeScript shapes instantaneously.</li>
  <li><strong>Text Diff Checker:</strong> Compare baseline and updated API snapshots, configs, or fixture outputs side-by-side in local memory.</li>
</ul>
`,
  howTo: [
    "Choose the utility tab you need at the top of the workspace: API Tester, Regex Tester, JSON Formatter, or Text Diff.",
    "In API Tester, select an HTTP method, enter a CORS-enabled URL, edit JSON Headers or Request Body, and click SEND.",
    "Inspect response status codes, elapsed round-trip milliseconds, and auto-formatted JSON, XML, HTML, or plain text responses.",
    "Switch seamlessly to Regex Tester, JSON Formatter, or Text Diff to verify patterns, payloads, and regression differences locally.",
  ],
  faq: [
    {
      question: "Which tools are included inside QA Workbench?",
      answer: "QA Workbench bundles four tabbed utilities: API Tester, Regex Tester, JSON Formatter, and Text Diff Checker.",
    },
    {
      question: "Why might an HTTP request to localhost or a third-party server fail in API Tester?",
      answer: "Browsers enforce CORS (Cross-Origin Resource Sharing) rules on client-side fetch requests. Target servers must return permissive Access-Control-Allow-Origin headers for browser requests to read responses.",
    },
    {
      question: "Does KaruviLab proxy or log requests sent via API Tester?",
      answer: "No. Fetch calls run directly from your browser tab to the target URL you specify—no intermediary server relays, logs, or stores your headers, tokens, or payloads.",
    },
    {
      question: "Do Regex Tester, JSON Formatter, and Text Diff require an internet connection?",
      answer: "No. Those three tabs execute 100% locally in your browser without making any network requests.",
    },
    {
      question: "Can I format non-JSON responses in API Tester?",
      answer: "Yes. Based on Content-Type headers, the response editor automatically highlights JSON, XML, HTML, CSS, JavaScript, or plain text.",
    },
  ],
  useCases: [
    "Testing REST API endpoints during frontend development and checking JSON response schemas.",
    "Comparing before-and-after API JSON outputs with Text Diff when debugging regressions.",
    "Developing validation regular expressions cleanly beside sample request payloads.",
    "Beautifying and checking syntax errors in raw request bodies before integration runs.",
  ],
  examples: [
    {
      label: "GET Request Inspection",
      input: "Method: GET | URL: https://jsonplaceholder.typicode.com/todos/1",
      output: "200 OK | Latency in ms | Syntax-highlighted JSON body in Response pane",
      description: "Verifies HTTP response codes, timing, and formatted JSON output in one screen.",
    },
    {
      label: "Response Regression Diff",
      input: "Paste v1 response in Original and v2 response in Modified inside Text Diff tab",
      output: "Line-by-line added/removed diff highlights",
      description: "Spotted schema changes quickly without leaving the QA suite.",
    },
    {
      label: "Pattern & Payload Triage",
      input: "Validate malformed JSON in JSON Formatter tab or check match groups in Regex Tester tab",
      output: "Instant local parse diagnostics and capture group breakdown",
      description: "Eliminates context switching during API bug investigations.",
    },
  ],
  commonErrors: [
    {
      error: "CORS Policy Blocking Requests to Local Dev APIs",
      fix: "Enable Access-Control-Allow-Origin headers on your local API dev server before issuing browser-initiated fetch requests.",
    },
    {
      error: "Invalid JSON Syntax Inside the Headers Editor",
      fix: "Ensure the Headers (JSON) editor contains valid double-quoted JSON keys and values before clicking SEND.",
    },
  ],
  alternatives: ["Regex Tester", "JSON Formatter", "Diff Checker", "Log Analyzer"],
};
