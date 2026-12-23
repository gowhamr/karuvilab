import { ToolContent } from '../../registry/types';

export const worldClock: ToolContent = {
  detailedDescription: `
<p>The KaruviLab World Clock compares live local time across international cities side by side using your browser's native <code>Intl.DateTimeFormat</code> IANA timezone database. Running 100% client-side with zero external time-server tracking or account logins, it pairs live digital or optional analog clock faces with automatic Daylight Saving Time (DST) handling, 9:00–18:00 Mon–Fri standard business-hour indicators, interactive time-travel sliders for scheduling future calls, and one-click CSV schedule export.</p>

<p>Coordinating distributed engineering, support, and market teams across continents fails when teams rely on static UTC offsets:</p>
<ul>
  <li><strong>Automatic IANA DST Awareness:</strong> Reads real browser timezone rules so seasonal US/EU clock shifts update automatically relative to fixed zones like India (IST) or Japan (JST).</li>
  <li><strong>Meeting Time-Travel Scrubber:</strong> Scrub forward or backward across hours to preview everyone's exact local date and clock time before locking calendar invites.</li>
  <li><strong>Custom Boards Persisted Offline:</strong> Search global cities and save pinned or reordered timezone boards locally inside your browser without accounts or telemetry.</li>
</ul>
`,
  howTo: [
    "View your active global city clocks right on the dashboard alongside UTC offsets and Mon–Fri 9:00–18:00 business-hour indicators.",
    "Click Add Country or City to search IANA timezones worldwide and pin new cities onto your board.",
    "Use the Meeting Time-Travel slider or ±1h buttons to preview future or past meeting windows across every city card simultaneously.",
    "Pin your home reference zone, reorder cards, copy individual timestamps, or export your board summary.",
  ],
  faq: [
    {
      question: "Does World Clock handle Daylight Saving Time (DST) switches automatically?",
      answer: "Yes. All local time formatting and UTC offsets derive directly from the browser's built-in IANA Intl timezone engine, so DST transitions adjust automatically.",
    },
    {
      question: "What schedule does the Business Hours badge use?",
      answer: "Business-hour indicators highlight standard Monday–Friday 09:00–18:00 local time. Keep in mind regions with Sunday–Thursday workweeks (such as UAE) follow different local schedules.",
    },
    {
      question: "How does Meeting Time-Travel help plan remote calls?",
      answer: "Sliding the time-travel offset lets you inspect exact local times—and calendar date rollovers—for every saved city hours or days ahead of a proposed meeting.",
    },
    {
      question: "Are my saved cities and pinned home timezone persisted across reloads?",
      answer: "Yes. Your timezone selection, pin state, and display preferences persist in local browser storage without accounts or uploads.",
    },
    {
      question: "Is my location or timezone list shared with any server?",
      answer: "No. System clock reading and timezone formatting occur 100% locally in browser memory.",
    },
  ],
  useCases: [
    "Finding overlapping Mon–Fri work hours across San Francisco, London, Bengaluru, and Tokyo.",
    "Checking whether a New York DST transition shifted standup timing relative to IST.",
    "Previewing exact international webinar launch dates and times with Time-Travel offsets.",
    "Exporting multi-city team timezone comparison tables to CSV for project handbooks.",
  ],
  examples: [
    {
      label: "US-UK-India Overlap Check",
      input: "Cities: New York (America/New_York), London (Europe/London), Mumbai (Asia/Kolkata)",
      output: "Live side-by-side cards showing local time, relative offset (+9.5h / +5.5h), and green 9–6 work status",
      description: "Highlights overlapping afternoon London and morning US / evening India hours.",
    },
    {
      label: "Future Deployment Window Scrubber",
      input: "Time-Travel Offset: +12h",
      output: "All cards advance 12 hours cleanly showing next-day dates where applicable",
      description: "Confirms global team coverage before scheduling overnight maintenance.",
    },
    {
      label: "Pinning Home Reference Zone",
      input: "Click Pin on Bengaluru (Asia/Kolkata)",
      output: "Marks reference zone and displays hours-ahead / hours-behind delta on every other city card",
      description: "Shows exact relative offset from your desk rather than guessing from UTC.",
    },
  ],
  commonErrors: [
    {
      error: "Host Computer System Clock Set Incorrectly",
      fix: "Browser Intl clocks compute all global zones from your device clock—enable automatic OS network time sync for exact accuracy.",
    },
    {
      error: "Assuming Cities in Middle East Observe Mon–Fri Workweeks",
      fix: "The built-in work-hours indicator assumes Mon–Fri 9:00–18:00; verify Sunday–Thursday holidays locally for MENA regions like Dubai.",
    },
  ],
  alternatives: ["UTC ↔ IST Converter", "Time Calculator", "Date Calculator", "Work Hours Calculator"],
};
