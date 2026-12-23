import { ToolContent } from '../../registry/types';

export const unixTimestamp: ToolContent = {
  detailedDescription: `
<p>The <strong>Unix Timestamp Converter</strong> translates between numeric Unix epoch timestamps—in <strong>seconds (10 digits)</strong>, <strong>milliseconds (13 digits)</strong>, <strong>microseconds (16 digits)</strong>, and <strong>nanoseconds (19 digits)</strong>—and human-readable UTC, ISO 8601, RFC 2822, and local timestamps directly inside your browser.</p>

<p>In addition to live epoch ticking and URL sharing, the workspace includes <strong>Epoch Math &amp; Offset</strong> (add/subtract seconds, minutes, hours, days, weeks, months, or years), <strong>Batch Converter</strong> (CSV/JSON export), 32-bit hex / Year 2038 overflow indicators, and language-ready code snippets across JavaScript, Python, Go, Rust, SQL, and Bash.</p>
`,
  howTo: [
    "Read the live current Unix epoch ticker at the top and copy seconds, milliseconds, or nanoseconds in one click.",
    "Use Single Converter to translate any epoch integer to UTC/ISO/RFC 2822 dates (auto-detecting unit precision or selecting manually), or switch to Date & Time → Epoch.",
    "Open Epoch Math & Offset to add or subtract arbitrary time intervals cleanly from any base timestamp.",
    "Switch to Batch Converter to convert multi-line timestamp lists and export results as CSV or JSON.",
  ],
  examples: [
    {
      label: "Decode 13-Digit Millisecond Epoch",
      input: "1771987200000 (auto-detected milliseconds)",
      output: "2026-02-25 UTC, ISO 8601, RFC 2822, day-of-year, and 32-bit hex breakdown",
      description: "Automatically detects s / ms / μs / ns precision without manual math.",
    },
    {
      label: "Check Year 2038 32-Bit Signed Overflow",
      input: "2147483648 (1 second past Jan 19, 2038 03:14:07 UTC)",
      output: "Explicit Y2038 Overflow warning badge + unsigned hex representation",
      description: "Highlights legacy 32-bit signed int32 integer rollover risks immediately.",
    },
    {
      label: "Convert Batch CSV Log Timestamps",
      input: "Multi-line list of API log epoch integers in Batch Converter",
      output: "Structured table mapping every row to Epoch (s) & ISO 8601 + Download CSV/JSON",
      description: "Processes incident logs locally without uploading timestamps externally.",
    },
  ],
  faq: [
    {
      question: "How does automatic unit detection distinguish seconds from milliseconds or nanoseconds?",
      answer: "It checks numeric magnitude around typical digit lengths (10 digits for seconds, 13 for milliseconds, 16 for microseconds, and 19 for nanoseconds) while letting you override the unit explicitly anytime.",
    },
    {
      question: "Does Date → Epoch account for Daylight Saving Time across regional presets?",
      answer: "Preset timezone offsets use fixed standard UTC offsets (for example UTC-5 for EST or UTC+5:30 for IST); switch presets cleanly if checking regional summer vs standard offsets.",
    },
    {
      question: "What is the Year 2038 (Y2038) warning badge?",
      answer: "Signed 32-bit integers overflow past 2,147,483,647 seconds (January 19, 2038 UTC). Timestamps beyond that boundary trigger a Y2038 warning for legacy database schemas.",
    },
    {
      question: "Is any production log timestamp sent over the internet?",
      answer: "No. Conversion, epoch math, batch parsing, and CSV/JSON export execute 100% locally in browser memory.",
    },
    {
      question: "Can I copy code snippets for common programming languages?",
      answer: "Yes. Open the Code Snippets tab to copy epoch-to-date and current-epoch examples ready for your backend language.",
    },
  ],
  useCases: [
    "Translating JWT exp/iat claim integers cleanly into readable UTC timestamps.",
    "Debugging microservice log batches offline and exporting CSV timeline tables.",
    "Auditing databases and C structs for signed 32-bit Year 2038 overflow boundaries.",
  ],
  commonErrors: [
    {
      error: "Timestamp lands in year 1970 or year 58,000",
      fix: "A millisecond integer was likely treated as seconds (or vice versa)—verify Auto-Detect or toggle Unit Resolution manually.",
    },
  ],
  alternatives: ["UTC ↔ IST Converter", "Date Calculator", "Time Calculator"],
};
