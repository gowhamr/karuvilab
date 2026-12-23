import { ToolContent } from '../../registry/types';

export const workHours: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Work Hours Calculator helps freelancers, shift workers, and engineering contractors track multi-day timesheets with automatic unpaid break deduction, overnight midnight rollover, daily 8-hour overtime tracking, and optional hourly earnings estimates. Built with IndexedDB local state persistence and zero server telemetry, your logged work schedules stay privately on your own device between sessions.</p>

<p>Manual timesheet spreadsheets frequently miscalculate shifts that cross midnight or include long unpaid breaks:</p>
<ul>
  <li><strong>Overnight Shift Rollover Before Break Subtraction:</strong> Shifts whose end clock time is earlier than start clock time (for example 22:00 to 06:30) roll forward across midnight cleanly before unpaid break minutes are deducted and clamped safely at zero.</li>
  <li><strong>Overtime Tracking (8h Threshold):</strong> Automatically flags worked hours exceeding 8 hours per shift row and sums cumulative regular and overtime totals.</li>
  <li><strong>Local IndexedDB Persistence &amp; Summary Export:</strong> Keeps your draft timesheet stored locally inside your browser and generates a clean formatted text summary for invoices and status updates.</li>
</ul>
`,
  howTo: [
    "Enter your shift Date, Start time, End time, and unpaid Break duration (in minutes) in the timesheet table.",
    "Optionally enter an Hourly Rate ($) at the top to calculate total estimated gross earnings.",
    "Click Add Row to log additional days across a week or billing period, or remove unwanted rows safely.",
    "Review Total Hours, Total Overtime, Days Logged, and Est. Earnings, then click Export Summary to copy your formatted timesheet.",
  ],
  faq: [
    {
      question: "How does Work Hours handle overnight night shifts crossing midnight?",
      answer: "Whenever a shift's end time is numerically earlier than its start time (for example 22:00 to 06:30), the calculator adds 24 hours across midnight first and only then subtracts unpaid break minutes.",
    },
    {
      question: "What happens if my entered break exceeds the shift length?",
      answer: "Net shift hours clamp cleanly to 0h 00m rather than wrapping around or turning negative.",
    },
    {
      question: "How is daily Overtime (OT) computed?",
      answer: "Any shift whose net worked duration (after unpaid break deduction) exceeds 8.0 hours counts the excess hours toward the Overtime column and Total Overtime metric.",
    },
    {
      question: "Do my logged shifts survive a browser refresh?",
      answer: "Yes. Rows and hourly rate are saved inside your browser's local IndexedDB storage without any cloud account or backend transmission.",
    },
    {
      question: "Does this calculator share my hourly billing rate or work schedule online?",
      answer: "No. All timesheet arithmetic and local persistence remain strictly inside your browser.",
    },
  ],
  useCases: [
    "Logging weekly freelance or consulting hours and exporting a formatted summary for invoicing.",
    "Calculating split-shift and overnight nursing, security, or support team durations cleanly.",
    "Double-checking employer payroll hours and overtime calculations offline.",
    "Tracking billable project sprints paired with an hourly billing rate.",
  ],
  examples: [
    {
      label: "Standard 9-to-6 Shift with 1h Lunch",
      input: "Start: 09:00 | End: 18:00 | Break: 60 min",
      output: "Hours: 8h 00m | OT: —",
      description: "Computes 9 elapsed hours minus 60 break minutes = 8 regular hours.",
    },
    {
      label: "Overnight Support Shift",
      input: "Start: 22:00 | End: 06:30 | Break: 30 min",
      output: "Hours: 8h 00m | OT: —",
      description: "Rolls 22:00→06:30 (8h 30m) across midnight before subtracting 30m break.",
    },
    {
      label: "Extended Sprint Day With Hourly Rate",
      input: "Start: 09:00 | End: 19:30 | Break: 30 min | Hourly Rate: $50",
      output: "Hours: 10h 00m | OT: 2h 00m | Est. Earnings: $500.00",
      description: "Flags 2 hours of overtime beyond the 8-hour threshold cleanly.",
    },
  ],
  commonErrors: [
    {
      error: "Entering Break Duration in Hours Instead of Minutes",
      fix: "Enter breaks in minutes (e.g. 30 for half an hour or 60 for one hour) since the column expects whole minutes.",
    },
    {
      error: "Assuming Overtime Is Weighted at 1.5× in Estimated Earnings",
      fix: "Estimated Earnings multiplies total net worked hours directly by your entered base Hourly Rate.",
    },
  ],
  alternatives: ["Time Calculator", "Date Calculator", "Indian Salary Calculator", "World Clock"],
};
