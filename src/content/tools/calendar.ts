import { ToolContent } from '../../registry/types';

export const calendarContent: ToolContent = {
  detailedDescription:
    "<p>The <strong>Calendar</strong> tool is a private, local-first event planner designed to run completely inside your browser without cloud accounts or remote syncing. All personal events are stored directly in your browser&apos;s IndexedDB database, adhering strictly to KaruviLab&apos;s zero-upload architecture so sensitive schedules, meeting locations, and notes stay on your device.</p><p>Switch seamlessly between <strong>Month</strong>, <strong>Week</strong>, <strong>Day</strong>, <strong>Agenda</strong>, and <strong>Year</strong> views, or browse the built-in offline dataset of global holidays, UN observances, and Indian festivals with category and importance filters. Events support recurring schedules (daily, weekly, monthly, yearly), category colors, and optional desktop notification reminders when you enable browser permission.</p><p>Your data remains portable at all times through standard <strong>iCalendar (.ics)</strong> import/export and full <strong>JSON</strong> backup/restore, allowing effortless migration between devices without any server intermediary. Built for speed with offline resilience, the entire interface responds immediately to clicks and keyboard shortcuts even without an active network connection.</p>",
  howTo: [
    "Switch between Month, Week, Day, Agenda, and Year views using the top view bar or press M, W, D, A, or Y.",
    "Click New Event (or press N) to schedule an event with title, start/end date-time, all-day toggle, recurrence rule, location, notes, and category color.",
    "Press S or / to open event search, filter by Personal or World Holidays, sort results, or narrow personal events by category color.",
    "Use the sidebar Event Preferences to toggle world observances, highlight Indian festivals, filter by category or importance, or enable desktop reminders.",
    "Export events as standard .ics files or download a JSON backup from the Data & Portability section, and restore or import anytime locally."
  ],
  examples: [
    {
      label: "Recurring Team Standup",
      description: "Creates a weekly repeating event stored privately in IndexedDB.",
      input: "Title: Weekly Sync, Start: Mon 09:30, Repeat: Weekly, Color: Indigo",
      output: "Appears automatically on every Monday across Month, Week, Day, and Agenda views."
    },
    {
      label: "ICS Interoperability Export",
      description: "Exports scheduled browser events into standard RFC 5545 iCalendar format.",
      input: "Click Export Events (.ics) in Data & Portability",
      output: "Downloads karuvilab-calendar-YYYY-MM-DD.ics with VEVENT entries and RRULE recurrence."
    },
    {
      label: "World Observances Lookup",
      description: "Filters global holidays and observances alongside your personal agenda.",
      input: "Open Search (/), switch to World Holidays tab, query 'Environment'",
      output: "Displays matching observance date, description, and reference details in the side panel."
    }
  ],
  faq: [
    {
      question: "Where are my calendar events saved?",
      answer: "All personal events are stored locally in your browser's IndexedDB storage. KaruviLab never transmits or stores your personal schedule on external servers."
    },
    {
      question: "Can I import and export events to other calendar apps?",
      answer: "Yes. Use Data & Portability in the sidebar to export or import standard .ics (iCalendar) files, or create and restore full JSON backups locally."
    },
    {
      question: "Can I use this calendar offline?",
      answer: "Yes. Once loaded, all views, IndexedDB reads and writes, search filters, ICS generation, and world observances continue working offline."
    },
    {
      question: "Does the calendar support recurring events?",
      answer: "Yes. When creating or editing an event, choose Daily, Weekly, Monthly, or Yearly recurrence, which is also preserved during .ics export and import."
    },
    {
      question: "Do desktop reminders upload anything to a push server?",
      answer: "No. Optional reminders use the browser Notification API locally on your device after you explicitly click Enable Event Reminders in the sidebar."
    }
  ],
  useCases: [
    "Managing private personal appointments and travel itineraries without cloud account tracking.",
    "Tracking project deadlines and recurring weekly check-ins inside an offline-capable browser workspace.",
    "Cross-referencing global observances and Indian cultural festivals with team or personal schedules.",
    "Importing .ics meeting invites or backing up local schedules as portable JSON archives."
  ],
  commonErrors: [
    {
      error: "Imported .ics file reports no valid events",
      fix: "Confirm the file contains standard BEGIN:VEVENT blocks with valid DTSTART and DTEND timestamps."
    },
    {
      error: "Events disappeared after clearing browser data",
      fix: "Local IndexedDB storage is tied to your browser profile; restore from a previously downloaded JSON backup or .ics export."
    }
  ]
};
