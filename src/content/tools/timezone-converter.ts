import { ToolContent } from '../../registry/types';

export const timezoneConverter: ToolContent = {
  detailedDescription: `
<p>The <strong>Time Zone Converter</strong> converts any chosen date and wall-clock time between global <strong>IANA time zones</strong> simultaneously inside your browser. Scrub hour intervals with the interactive slider, inspect relative <strong>Next Day / Previous Day</strong> date rollovers, view exact hour/minute offsets, and adjust multiple city cards cleanly side by side.</p>

<p>Powered by two-pass <code>Intl.DateTimeFormat</code> IANA zone resolution, the converter accurately accounts for seasonal Daylight Saving Time boundaries across North America, Europe, Asia, and fixed-offset regions without sending calendar times externally.</p>
`,
  howTo: [
    "Set Select Date & Time (or scrub across 24 hours with Scrub Time) and pick your Base Time Zone.",
    "Review the target city cards showing local time, calendar date, Next/Previous Day badges, and relative offset (+5h 30m, -4h, etc.).",
    "Click the Add Time Zone search box (or Add another zone card) to add up to 6 global target zones.",
    "Click Set to Now to snap immediately to current local wall time, or copy any city's formatted timestamp.",
  ],
  examples: [
    {
      label: "Compare London, Tokyo, and New York Standup",
      input: "Base: America/New_York 09:00 AM -> Targets: Europe/London, Asia/Tokyo",
      output: "London (+5h or +4h across DST gap) and Tokyo (+13h / +14h Next Day badge)",
      description: "Highlights exact DST-adjusted meeting windows and overnight date flips.",
    },
    {
      label: "Check Half-Hour India Standard Time Offset",
      input: "Base: UTC -> Target: Asia/Kolkata",
      output: "Accurate +5h 30m offset label with formatted local IST date and time",
      description: "Handles 30- and 45-minute regional offsets cleanly.",
    },
    {
      label: "Scrub Webinar Launch Window",
      input: "Drag Scrub Time slider from 9:00 AM to 4:00 PM",
      output: "All target city cards update dynamically without re-typing timestamps",
      description: "Quickly spots timezone-friendly presentation times.",
    },
  ],
  faq: [
    {
      question: "Does Time Zone Converter adjust automatically for Daylight Saving Time (DST)?",
      answer: "Yes. Two-pass resolution using your browser's native IANA Intl.DateTimeFormat database applies exact historical and future DST transitions for the selected date.",
    },
    {
      question: "Why save UTC in databases instead of local strings?",
      answer: "Local wall-clock timestamps omit offset and DST context—storing UTC ISO-8601 strings or Unix epoch timestamps keeps timestamps unambiguous globally.",
    },
    {
      question: "How many target time zones can I compare at once?",
      answer: "Up to 6 target city cards can be compared simultaneously alongside your chosen base zone.",
    },
    {
      question: "Are my calendar dates or meeting times uploaded anywhere?",
      answer: "Never. All timezone lookup and formatting happen completely locally in browser memory.",
    },
    {
      question: "When should I use World Clock vs Time Zone Converter?",
      answer: "Use World Clock for monitoring live ticking global boards; use Time Zone Converter when converting a specific arbitrary future date and time.",
    },
  ],
  useCases: [
    "Scheduling cross-continental engineering calls around US/EU DST transition weeks.",
    "Converting client event announcements between local IANA cities accurately.",
    "Checking Next Day / Previous Day date rollovers between US West Coast and APAC teams.",
  ],
  commonErrors: [
    {
      error: "Skipped Hour During Spring-Forward DST",
      fix: "Times like 2:30 AM on a spring-forward Sunday don't exist locally—browser Intl resolves them seamlessly to the adjacent shifted offset.",
    },
  ],
  alternatives: ["World Clock", "UTC ↔ IST Converter", "Unix Timestamp Converter"],
};
