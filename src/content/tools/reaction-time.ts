import { ToolContent } from '../../registry/types';

export const reactionTime: ToolContent = {
  detailedDescription: `
# Reaction Time Test: High-Resolution \`performance.now()\` Latency Measurement

Reaction Time Test measures human visual response speed in milliseconds using the browser's high-resolution \`performance.now()\` monotonic clock. Wait cleanly through a randomized \`1.5s–4.5s\` delay, react the instant the arena shifts to the go stimulus, and inspect your average and personal best timings.

---

## Why \`performance.now()\` Matters Over \`Date.now()\`

\`Date.now()\` relies on the operating system wall clock, which can jump backwards or forwards during NTP clock synchronization and typically lacks sub-millisecond stability across browser engines.

In contrast, \`performance.now()\` measures monotonic elapsed time from page origin—making intervals strictly ordered so the delta between visual stimulus presentation and click/Spacebar capture accurately reflects browser-plus-human latency.

Every test runs strictly offline, detects false starts before the stimulus turns active, computes rolling session averages from your attempt history, and stores your lowest millisecond time in IndexedDB.
`,
  howTo: [
    "Click the test pad (or press Spacebar while not focused on another control) to enter the randomized Waiting phase.",
    "Hold steady during the unpredictable 1.5s to 4.5s waiting window without clicking early.",
    "React immediately by clicking or pressing Space the moment the target panel changes to the green go stimulus.",
    "Repeat multiple rounds to inspect your session attempt history, mean response latency, and IndexedDB personal best."
  ],
  examples: [
    {
      label: "Clean Visual Stimulus Capture",
      input: "Wait 2.8s -> screen turns green -> click after 218ms",
      output: "Records 218 ms in attempt list and updates rolling average & best.",
      description: "Monotonic timer starts at stimulus transition and stops on the input event."
    },
    {
      label: "False Start Penalty Guard",
      input: "Click before stimulus appears during the Waiting window",
      output: "Clears pending timer and reports 'Too Soon!' without polluting your history.",
      description: "Prevents lucky pre-clicks from faking a sub-100ms personal best."
    },
    {
      label: "Keyboard vs. Mouse Hardware Check",
      input: "Run 5 trials using mouse click vs. 5 trials pressing Spacebar",
      output: "Compare average latency differences caused by switch actuation travel.",
      description: "High-polling wired peripherals and Spacebar taps often shave 10–30ms off touchscreen or trackpad taps."
    }
  ],
  faq: [
    {
      question: "What is an average human visual reaction time in a browser test?",
      answer: "Most users score between 200ms and 300ms on a 60Hz display, accounting for eye-to-finger reflex plus 15–40ms of screen refresh and input polling delay."
    },
    {
      question: "Why does the waiting period randomize between 1.5 and 4.5 seconds?",
      answer: "A fixed countdown would measure rhythm prediction rather than true visual reaction speed. Randomizing the delay forces genuine sensory detection."
    },
    {
      question: "What happens if I click early?",
      answer: "Early clicks trigger a Too Soon penalty, abort the pending timer cleanly, and exclude the invalid attempt from your history."
    },
    {
      question: "Does display refresh rate affect measured milliseconds?",
      answer: "Yes. A 120Hz or 144Hz panel displays the stimulus frame sooner and with less motion blur than a 60Hz screen or wireless Bluetooth mouse."
    },
    {
      question: "Are my reaction scores uploaded anywhere?",
      answer: "No. Your session history stays in memory and your personal best time is stored locally in IndexedDB inside your browser."
    }
  ],
  useCases: [
    "Benchmarking personal alertness during focus blocks or after breaks.",
    "Comparing input latency across mice, keyboards, trackpads, and 60Hz vs. 120Hz displays.",
    "Demonstrating monotonic `performance.now()` timing vs. wall-clock timers."
  ],
  commonErrors: [
    {
      error: "Frequent 'Too Soon!' penalties",
      fix: "Wait calmly for the visual color shift rather than anticipating a fixed 2-second rhythm."
    },
    {
      error: "Unusually slow spikes above 400ms on battery power",
      fix: "Browser power-saver modes throttle refresh rates and background timers; test on an active foreground tab."
    }
  ],
  alternatives: ["Color Match", "Snake Game", "Tic-Tac-Toe"]
};
