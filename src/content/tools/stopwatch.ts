import { ToolContent } from '../../registry/types';

export const stopwatch: ToolContent = {
  detailedDescription:
    "<p>The <strong>Stopwatch</strong> tool is a high-precision client-side timing suite powered by the browser&apos;s monotonic <code>performance.now()</code> clock and <code>requestAnimationFrame</code> rendering loop. Because monotonic timestamps never jump backward on system clock syncs or daylight-saving transitions, elapsed times and lap splits stay accurate entirely offline with zero server communication.</p><p>Switch seamlessly between four dedicated timing modes: the standard <strong>Stopwatch</strong> with selectable seconds, centiseconds, or milliseconds precision; an audible <strong>Countdown</strong> start that launches straight into timing; a configurable <strong>Interval (HIIT)</strong> work-and-rest workout timer; and a visual/audio <strong>Reaction Test</strong> benchmark scored against human response tiers.</p><p>Recorded laps automatically compute split times, fastest and slowest highlights, pace progression slopes, lap time distributions, and an interactive SVG pace curve. Complete timing sessions and personal bests can be saved privately to IndexedDB, compared side-by-side, copied to clipboard, or exported locally as CSV or JSON reports, with automatic Screen Wake Lock support when permitted by your browser.</p>",
  howTo: [
    "Select Stopwatch, Countdown, Interval (HIIT), or Reaction Test from the top mode bar.",
    "In Stopwatch mode, choose seconds (.0s), centiseconds (.00s), or milliseconds (.000s) precision and click Start or press Space.",
    "Press L or click Lap while running to record split times, live pace deltas, and chart lap trends.",
    "Save completed runs to IndexedDB via Save, open Records & History to compare two sessions, or export CSV and JSON reports locally.",
    "Use Countdown mode for hands-free starts, Interval mode for custom work/rest rounds, or Reaction Test to measure reflex latency in milliseconds."
  ],
  examples: [
    {
      label: "Track Intervals & Split Deltas",
      description: "Record sequential laps to pinpoint fastest, slowest, and average pace consistency.",
      input: "Start Stopwatch -> Record 4 Laps with L shortcut",
      output: "Live lap table with Best/Slow badges, +/- diff deltas, SVG pace curve, and CSV export."
    },
    {
      label: "Configurable HIIT Rounds",
      description: "Alternate effort and recovery intervals with synthesized Web Audio cues.",
      input: "Work: 30s, Rest: 10s, Rounds: 8",
      output: "3-second preparation countdown followed by 8 automated work/rest cycles and completion chime."
    },
    {
      label: "Human Reaction Benchmark",
      description: "Measure visual stimulus response latency without network jitter.",
      input: "Start Reaction Test -> Click immediately when banner turns green",
      output: "Millisecond latency score, tier classification (<200 ms Top Tier, 200-260 ms Fast), median, and tier chart."
    }
  ],
  faq: [
    {
      question: "Why does this stopwatch stay accurate if my system clock adjusts?",
      answer: "It computes elapsed durations from performance.now() monotonic timestamps rather than Date.now(), so NTP time adjustments or timezone shifts cannot skew active timing."
    },
    {
      question: "Does timing continue accurately if I switch browser tabs?",
      answer: "Yes. Because elapsed time is anchored to the start timestamp via performance.now(), switching back immediately resynchronizes the true elapsed duration on visibility change."
    },
    {
      question: "Where are saved sessions and personal records stored?",
      answer: "All saved sessions, lap arrays, personal bests, and preferences are persisted locally in your browser's IndexedDB storage and never leave your device."
    },
    {
      question: "Are external sound files required for countdown and HIIT bells?",
      answer: "No. Audio cues are synthesized locally on demand via the Web Audio API and can be muted anytime from Stopwatch Settings."
    },
    {
      question: "Can I export lap splits for spreadsheet analysis?",
      answer: "Yes. After recording laps, use Copy, CSV, or JSON buttons in the Lap Times panel to copy formatted reports or download files directly."
    }
  ],
  useCases: [
    "Timing sprint splits, track intervals, and speed-cubing or typing drills with sub-second accuracy.",
    "Running structured HIIT, Tabata, or pomodoro-style work/rest workouts with audible transitions.",
    "Comparing athletic or productivity test sessions side-by-side over time in local IndexedDB history.",
    "Measuring visual reaction latency and pacing consistency offline in a fullscreen dashboard layout."
  ],
  commonErrors: [
    {
      error: "Reaction test shows Too Soon warning",
      fix: "Wait until the screen turns green before clicking or pressing Space; premature inputs register as a false start to preserve benchmark integrity."
    },
    {
      error: "Audio cues do not play on mobile",
      fix: "Ensure Stopwatch Settings sound toggle is enabled and interact once with a Start/Tap button so mobile browsers unlock Web Audio playback."
    }
  ]
};
