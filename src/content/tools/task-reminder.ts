import { ToolContent } from '../../registry/types';

export const taskReminder: ToolContent = {
  detailedDescription:
    "<p>The <strong>Task Reminder</strong> tool is a lightweight, zero-account to-do manager that saves tasks and due dates locally in your browser&apos;s `localStorage`. Because nothing leaves your device, personal checklists, errands, and sensitive reminders remain private without remote accounts or third-party cloud synchronization.</p><p>Add tasks with optional due dates, switch cleanly between <strong>All</strong>, <strong>Active</strong>, and <strong>Completed</strong> tabs, monitor pending counts, clear completed items with one click, and identify overdue entries at a glance using local timezone date comparisons.</p><p>When you opt in to browser alerts using the notification button below the list, the tool also raises a local summary notification whenever tasks are due today or overdue on page load—and works completely offline once loaded.</p>",
  howTo: [
    "Type a task description into the input field and pick an optional due date.",
    "Click Add Task to append the item directly to your local browser task list.",
    "Toggle a task's checkbox button to mark it done, or click the remove icon to delete it permanently.",
    "Filter tasks using All, Active, or Completed tabs, or click Clear Done to prune completed items.",
    "Optionally click Enable Browser Alerts below the panel to receive desktop reminders for tasks due today or overdue."
  ],
  examples: [
    {
      label: "Daily Work Checklist",
      description: "Track immediate action items without external login.",
      input: "Task: Review PR #142 | Due Date: Today",
      output: "Appears under All and Active with today's due badge and local persistence."
    },
    {
      label: "Overdue Detection",
      description: "Highlights missed deadlines automatically in local time.",
      input: "Task: File expense claim | Due Date: Yesterday",
      output: "Displays an Overdue badge in the task row without false timezone offset errors."
    },
    {
      label: "Prune Completed Items",
      description: "Keep active task views clutter-free after finishing items.",
      input: "Mark 3 tasks done -> Click Clear Done",
      output: "Removes finished tasks cleanly while preserving active tasks in localStorage."
    }
  ],
  faq: [
    {
      question: "Where are my tasks stored?",
      answer: "All tasks and due dates are stored locally inside your browser's localStorage key (karuvilab-tasks). Nothing is transmitted to remote servers."
    },
    {
      question: "Do tasks persist across browser restarts?",
      answer: "Yes, tasks stay intact across reloads and restarts unless you clear site storage or run in an ephemeral private/incognito window."
    },
    {
      question: "Can I use Task Reminder offline?",
      answer: "Yes. Adding, completing, filtering, and overdue checking all run 100% locally in your browser without internet connectivity."
    },
    {
      question: "Why didn't browser notifications appear automatically?",
      answer: "The tool respects browser permission hygiene and waits for you to click Enable Browser Alerts explicitly before requesting notification access."
    },
    {
      question: "Can I sync these tasks between my laptop and phone?",
      answer: "No. Because localStorage stays strictly inside a single browser profile for privacy, lists do not sync across devices."
    }
  ],
  useCases: [
    "Maintaining a fast scratchpad of daily engineering tasks in a pinned browser tab.",
    "Tracking deadlines with local overdue visual alerts.",
    "Managing private errands or sensitive action items without cloud accounts.",
    "Quickly filtering open versus completed items during a work sprint."
  ],
  commonErrors: [
    {
      error: "Tasks disappear after closing browser window",
      fix: "Confirm you are not browsing in incognito/private mode or using an extension that wipes localStorage on exit."
    },
    {
      error: "Desktop alert banner not popping up",
      fix: "Check whether browser notifications were blocked in site permissions; overdue and due badges still display directly in the task list."
    }
  ],
  alternatives: ["Calendar", "Notes", "Pomodoro Timer"]
};
