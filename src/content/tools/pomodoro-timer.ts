import { ToolContent } from '../../registry/types';

export const pomodoroTimer: ToolContent = {
  detailedDescription: `
<p>The <strong>Pomodoro Timer</strong> implements Francesco Cirillo's timeboxing workflow directly inside your browser—pairing customizable <strong>Focus</strong>, <strong>Short Break</strong>, and automatic <strong>Long Break</strong> (every 4 completed focus cycles) intervals with a distraction-free fullscreen mode, persistent IndexedDB history, Web Audio completion alerts, and browser notifications.</p>

<p>Because session counts, cycle streaks, and custom durations stay strictly inside local IndexedDB storage, deep-work routines never leak to third-party productivity trackers.</p>
`,
  howTo: [
    "Select Focus, Short Break, or Long Break tabs—or adjust custom minute lengths inside Timer Settings.",
    "Click the central Play button to begin counting down (progress updates cleanly in both ring arc and browser tab title).",
    "Pause anytime without losing your remaining seconds, resume later, or Reset to restart the current mode.",
    "After 4 completed Focus sessions, the timer rotates smoothly into your configured Long Break duration automatically.",
  ],
  examples: [
    {
      label: "Classic 25 / 5 Deep-Work Block",
      input: "Focus: 25m -> complete -> automatic Short Break: 5m",
      output: "DailyCompleted counter increments cleanly and logs session locally in IndexedDB",
      description: "Tracks daily focus momentum completely offline.",
    },
    {
      label: "Pause Mid-Focus Without Losing Progress",
      input: "Pause at 14:22 remaining -> resume 5 minutes later",
      output: "Continues right from 14:22 instead of resetting to 25:00",
      description: "Safe pause/resume handling during unexpected interruptions.",
    },
    {
      label: "Long Break Cycle Every 4 Pomodoros",
      input: "Complete 4th Focus session (default 15m Long Break)",
      output: "Automatically transitions into Long Break mode for mental recovery",
      description: "Implements the complete 4-cycle Pomodoro cadence.",
    },
  ],
  faq: [
    {
      question: "How do Long Breaks work automatically?",
      answer: "After every 4th completed Focus session in a day, the timer transitions automatically to your configured Long Break interval instead of a Short Break.",
    },
    {
      question: "Does clicking Pause reset my remaining focus minutes?",
      answer: "No. Pausing preserves exact remaining seconds until you click Resume or manually click Reset.",
    },
    {
      question: "Where is my session history and custom duration stored?",
      answer: "Everything persists privately in your browser via IndexedDB with zero accounts or telemetry.",
    },
    {
      question: "Does Pomodoro Timer function offline?",
      answer: "Yes. Once loaded, timers, audio chimes, and IndexedDB history logging work offline cleanly.",
    },
    {
      question: "Can I customize focus, short break, and long break lengths?",
      answer: "Yes. Click the gear Settings icon to customize Focus (1–60m), Short Break (1–30m), and Long Break (1–45m).",
    },
  ],
  useCases: [
    "Structuring deep coding, writing, or exam study sprints with healthy breaks.",
    "Tracking daily completed pomodoros privately offline.",
    "Running calm fullscreen desk focus timers on secondary monitors.",
  ],
  commonErrors: [
    {
      error: "Desktop Notifications Blocked",
      fix: "If browser notifications were blocked earlier, enable notifications in browser site settings—synthesized Web Audio alerts still chime locally.",
    },
  ],
  alternatives: ["Countdown Timer", "Stopwatch", "Task Reminder"],
};
