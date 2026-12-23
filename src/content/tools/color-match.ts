import { ToolContent } from '../../registry/types';

export const colorMatch: ToolContent = {
  detailedDescription: `
# Color Match: HSL Visual Discrimination & Streak Challenge

Color Match tests hue, saturation, and lightness perception under a crisp 5-second countdown per round. Given a target color swatch at the top, pick the exact match from a grid of subtle HSL distractors before the timer hits zero.

---

## Progressive HSL Color Distance

Every round converts color values in **HSL (Hue, Saturation, Lightness)** coordinates:
- Early rounds present easily distinguishable distractor swatches so your eye calibrates to the target tile.
- As your streak climbs, distractor swatches tighten their HSL delta closer to the target swatch and grid complexity increases—challenging real-world UI contrast judgment and shade matching.
- Accurate streaks count toward your personal best record stored locally in browser IndexedDB (` + "`karuvi.breaktime.colormatch.best`" + `), alongside total accuracy percentage.
`,
  howTo: [
    "Press Start Challenge to reveal your target swatch and the candidate grid.",
    "Compare the target swatch hue and brightness against every choice below before the 5-second timer runs out.",
    "Select the exact matching swatch to extend your streak, increase round accuracy, and unlock tighter HSL deltas.",
    "Review why a streak ended (incorrect pick vs. timeout) and restart immediately to beat your IndexedDB best streak."
  ],
  examples: [
    {
      label: "Early-Round Calibration (Wide Hue Delta)",
      input: "Target swatch hsl(210, 75%, 52%); distractors shifted 25–40° in hue",
      output: "Immediate visual selection extends streak to 1 and resets 5s timer.",
      description: "High initial hue separation makes the opening rounds crisp and readable."
    },
    {
      label: "Deep-Streak Lightness Discrimination",
      input: "Streak 12: distractors differ by single-digit lightness or hue degrees",
      output: "Subtle shade comparison rewards careful foveal focus.",
      description: "Tests fine designer/developer perception of near-identical UI surface shades."
    },
    {
      label: "Timeout Safety Transition",
      input: "Countdown reaches 0s before a swatch is clicked",
      output: "Game-over state clearly flags 'Time ran out' and records accuracy & best streak.",
      description: "Distinguishes hesitation timeouts from misread color selections."
    }
  ],
  faq: [
    {
      question: "How long do I have to pick a swatch in each round?",
      answer: "Each round gives you a fresh 5-second countdown timer. Picking the exact swatch immediately starts the next round."
    },
    {
      question: "Does Color Match get harder as my streak grows?",
      answer: "Yes. Higher streaks shrink the HSL differences between the target color and distractor swatches."
    },
    {
      question: "Why use HSL instead of RGB for color tests?",
      answer: "HSL separates Hue, Saturation, and Lightness cleanly so distractor deltas scale perceptually more predictably than raw RGB channel steps."
    },
    {
      question: "Do monitor Night Shift or Blue Light filters affect difficulty?",
      answer: "Yes—calibrated, neutral color profiles without warm night overlays make subtle lightness and blue/teal deltas much easier to separate."
    },
    {
      question: "Where is my best streak saved?",
      answer: "Your personal best streak is saved locally in your browser's IndexedDB with zero telemetry or server uploads."
    }
  ],
  useCases: [
    "Warming up visual color discernment for UI designers and front-end developers.",
    "Testing subtle display contrast and monitor hue uniformity offline.",
    "Short 60-second reflex and focus breaks in the browser."
  ],
  commonErrors: [
    {
      error: "Distractor tiles look identical on low display brightness",
      fix: "Raise screen brightness and pause warm Blue Light / Night Shift filters when aiming for high streaks."
    },
    {
      error: "Round ends before clicking a swatch",
      fix: "Watch the 5-second timer indicator—if undecided past 3 seconds, trust your initial focal impression rather than hovering repeatedly."
    }
  ],
  alternatives: ["Reaction Time Test", "Memory Match", "Word Guess"]
};
