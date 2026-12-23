import { ToolContent } from '../../registry/types';

export const countdownTimer: ToolContent = {
  detailedDescription: `
<p>The <strong>Countdown Timer</strong> provides high-precision timing with optional millisecond resolution, instant presets (<strong>1m</strong> through <strong>1h</strong>), customizable hours/minutes/seconds inputs, fullscreen dashboard themes, synthesized Web Audio alarm tones, and background-safe completion notifications inside your browser.</p>

<p>Even if you switch browser tabs during a focus sprint or kitchen timer, a background timer fallback guarantees the audio beep and desktop notification trigger reliably when zero is reached.</p>
`,
  howTo: [
    "Click one of the quick duration presets (1m, 3m, 5m, 10m, 15m, 30m, 1h) or enter custom Hours, Minutes, and Seconds.",
    "Toggle Show Milliseconds or Play Alarm Sound according to your workflow.",
    "Click Start Timer cleanly, and Pause, Resume, or Reset anytime while counting down.",
    "Optionally open Fullscreen Dashboard mode from the shell bar for wall-display visibility.",
  ],
  examples: [
    {
      label: "Five-Minute Standup Sync Timer",
      input: "Preset: 5m -> Start Timer",
      output: "Live 05:00 countdown in browser tab title and optional Web Audio alarm at 00:00",
      description: "Keeps daily standups crisp without third-party timer websites.",
    },
    {
      label: "Lightning Talk Fullscreen Clock",
      input: "Input: 00:15:00 -> Fullscreen Dashboard -> Large theme",
      output: "Distraction-free high-contrast stage timer with ESC exit",
      description: "Readable across rooms with zero ad clutter.",
    },
    {
      label: "Pause Mid-Session and Resume",
      input: "Click Pause at 02:14 remaining -> Resume later",
      output: "Continues accurately from 02:14 using performance.now() delta timing",
      description: "Maintains exact remaining interval cleanly without drift.",
    },
  ],
  faq: [
    {
      question: "Will the alarm still trigger if I switch to another browser tab?",
      answer: "Yes. Alongside requestAnimationFrame visual updates, a scheduled timer guarantees sound and notification delivery even when background-tab frame throttling pauses screen painting.",
    },
    {
      question: "Does Countdown Timer work offline?",
      answer: "Yes. Timing, synthesized Web Audio tones, and IndexedDB preferences operate 100% locally offline.",
    },
    {
      question: "Why might desktop notifications not appear?",
      answer: "Notifications require granting browser notification permission when prompted; Web Audio sound still plays independently when enabled.",
    },
    {
      question: "Can I see remaining time while working in other tabs?",
      answer: "Yes. The live countdown updates directly in the browser tab title while active.",
    },
    {
      question: "Is any timer log or schedule sent to a server?",
      answer: "Never. Everything stays inside browser memory and local storage.",
    },
  ],
  useCases: [
    "Timeboxing code reviews, interviews, and lightning talks in fullscreen view.",
    "Tracking sprints and breaks cleanly in browser tab titles offline.",
    "Timing quick desk exercises or tea breaks locally without phone apps.",
  ],
  commonErrors: [
    {
      error: "Alarm Muted by Browser Autoplay Policy",
      fix: "Click Start Timer manually in the tab so browser audio gestures remain authorized.",
    },
  ],
  alternatives: ["Pomodoro Timer", "Stopwatch", "World Clock"],
};
