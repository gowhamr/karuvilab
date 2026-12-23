import { ToolContent } from '../../registry/types';

export const utcIstConverter: ToolContent = {
  detailedDescription: `
<p>The KaruviLab UTC ↔ IST Converter deterministically converts timestamps and civil datetimes between Coordinated Universal Time (UTC) and Indian Standard Time (IST, fixed UTC+05:30). Running 100% locally in your browser with zero tracking telemetry or external API calls, it supports instant single conversions, 12/24-hour toggles, minute/second/millisecond precision, 10- and 13-digit Unix epoch timestamps, ISO 8601 strings, next/previous calendar day rollover alerts, and multi-line batch CSV/JSON exports.</p>

<p>Working across international production logs and India market schedules involves subtle pitfalls that trip up manual mental arithmetic:</p>
<ul>
  <li><strong>Half-Hour Fixed Offset:</strong> Because IST stays permanently at +5 hours 30 minutes year-round without Daylight Saving Time, late-evening UTC timestamps (18:30–23:59) cross into tomorrow in India (+1 Day) while early-morning IST hours (00:00–05:29) sit on yesterday's calendar date in UTC (-1 Day).</li>
  <li><strong>True Unix Epoch Handling:</strong> Numeric 10-digit seconds and 13-digit milliseconds always represent absolute UTC instants regardless of conversion direction, preventing off-by-5.5h mistakes.</li>
  <li><strong>Batch Processing &amp; Parity Check:</strong> Convert lists of log timestamps cleanly in Batch mode with downloadable CSV and JSON tables, and verify zero-drift round-trip UTC ⇄ IST parity.</li>
</ul>
`,
  howTo: [
    "Enter a civil date/time, ISO 8601 string (such as 2026-08-25T12:00:00Z), or Unix epoch timestamp in seconds or milliseconds.",
    "Click the Direction Swap button (⇄) to switch seamlessly between UTC → IST and IST → UTC conversion.",
    "Select 12H (AM/PM) or 24H display, choose Min/Sec/MS precision, or pick presets like Now, Midnight UTC, Midnight IST, or IST Market Open/Close.",
    "Switch to Batch & CSV / JSON to convert multi-line timestamp lists and export downloadable CSV or JSON tables.",
  ],
  faq: [
    {
      question: "What is the exact time difference between UTC and IST?",
      answer: "Indian Standard Time (IST) is permanently 5 hours and 30 minutes ahead of UTC (UTC+05:30), calculated from India's 82.5°E reference meridian in Mirzapur.",
    },
    {
      question: "Does India ever observe Daylight Saving Time (DST)?",
      answer: "No. India stays at a constant +05:30 UTC offset year-round, although countries in US and European time zones shift seasonally around India.",
    },
    {
      question: "What do the +1 Day and -1 Day calendar rollover indicators mean?",
      answer: "Because IST leads UTC by 5.5 hours, 19:00 UTC on Tuesday is already 00:30 IST on Wednesday (+1 Day). Conversely, 02:00 IST on Wednesday corresponds to 20:30 UTC on Tuesday (-1 Day).",
    },
    {
      question: "Are Unix epoch numbers interpreted as UTC even when IST → UTC mode is active?",
      answer: "Yes. Unix epoch seconds and milliseconds represent universal UTC seconds since 1970-01-01T00:00:00Z by specification, so entering a numeric epoch always anchors cleanly to UTC before formatting both zones.",
    },
    {
      question: "Can I convert multi-line server log timestamps at once?",
      answer: "Yes. Switch to the Batch & CSV / JSON tab, choose your batch source direction, paste one timestamp per line, and download structured CSV or JSON output offline.",
    },
  ],
  useCases: [
    "Translating UTC Kubernetes and CI/CD timestamps into Indian Standard Time during incident triage.",
    "Aligning NSE/BSE (09:15–15:30 IST) and NYSE/LSE trading windows without date errors.",
    "Scheduling cross-continental engineering standups cleanly across +1 / -1 calendar day rollovers.",
    "Bulk converting CSV/JSON log timestamps in batch mode without uploading proprietary logs.",
  ],
  examples: [
    {
      label: "Evening UTC Rolling Into Next Calendar Day in IST",
      input: "Direction: UTC → IST | Input: 2026-08-25T20:00:00Z",
      output: "26 Aug 2026 • 01:30:00 AM IST (+1 Day Rollover) | Epoch: 1787688000s",
      description: "Alerts immediately that adding 5h 30m pushes the Indian date forward to August 26.",
    },
    {
      label: "Early Morning IST Converting to Previous UTC Day",
      input: "Direction: IST → UTC | Input: 2026-08-25 02:00:00",
      output: "2026-08-24T20:30:00Z (-1 Day Previous UTC Day)",
      description: "Avoids scheduling 02:00 IST cron jobs on the wrong UTC calendar date.",
    },
    {
      label: "Millisecond Unix Epoch Decoding",
      input: "Input: 1787682084123 | Precision: MS",
      output: "Decoded UTC & IST timestamps with millisecond fraction preserved cleanly",
      description: "Detects 13-digit epoch integers automatically alongside 10-digit seconds.",
    },
  ],
  commonErrors: [
    {
      error: "Assuming India Shifts +/-1 Hour With US or EU Daylight Saving Switches",
      fix: "IST remains fixed at +05:30 year-round; overlap with London or New York shifts by one hour only because UK/US clocks move.",
    },
    {
      error: "Forgetting Calendar Date Changes Across Late-Evening UTC Deploy Windows",
      fix: "Check the calendar rollover alert banner whenever converting between 18:30 and 23:59 UTC.",
    },
  ],
  alternatives: ["World Clock", "Unix Timestamp Converter", "Time Calculator", "Date Calculator"],
};
