import { ToolContent } from '../../registry/types';

export const wordGuess: ToolContent = {
  detailedDescription: `
# Word Guess: Two-Pass Letter Evaluation & Wordle Mechanics

Word Guess is a 5-letter deduction puzzle played entirely offline in your browser. You have six attempts to deduce the hidden word using positional color feedback after each valid guess.

---

## How Duplicate-Letter Scoring Works

Evaluating a word puzzle accurately requires more than checking whether each character exists in the target word. If a target word has one \`E\` and your guess contains two \`E\`s, a naive pass highlights both as misplaced hints, misleading the player.

To avoid false positives, Word Guess runs a **two-pass frequency match**:
1. **Pass 1 — Exact Positional Matches:** Every index where \`guess[i] === target[i]\` is marked exact (green), and that letter's remaining count in the target frequency table is decremented.
2. **Pass 2 — Misplaced Letter Matches:** For remaining unhighlighted positions, the evaluator checks whether the remaining count for \`guess[i]\` is greater than zero. Only as many yellow hints are awarded as remain unmatched in the secret word.

---

## Privacy & Local Persistence

Your game history—games played, win rate, current streak, max streak, and 1-to-6 guess distribution—stays exclusively in browser IndexedDB (\`karuvi.breaktime.wordguess.stats\`). No words, keystrokes, or statistics leave your device.
`,
  howTo: [
    "Type a valid 5-letter guess using your physical keyboard or the on-screen QWERTY buttons.",
    "Press Enter (or tap the on-screen Enter key) to submit your guess and inspect tile colors.",
    "Use green tiles to lock exact positions, yellow tiles to reposition matching letters, and eliminated gray keys to narrow remaining candidates.",
    "Solve the hidden word within 6 rows and check your local streak statistics or start a fresh round with New Word."
  ],
  examples: [
    {
      label: "Duplicate Letter Disambiguation",
      input: "Target: CRANE | Guess: EERIE",
      output: "Position 4 (E) is Exact (Green); first E and remaining duplicate E's are Absent (Gray).",
      description: "Pass 1 consumes the single 'E' at index 4 so earlier E guesses never report misleading yellow matches."
    },
    {
      label: "Vowel & Common Consonant Opener",
      input: "Target: LIGHT | Guess: SLATE",
      output: "L is Misplaced (Yellow); S, A, T, E are Absent (Gray).",
      description: "Eliminates four common letters immediately while pinning down an L candidate for row two."
    },
    {
      label: "Keyboard Key Status Aggregation",
      input: "Row 1 marks 'A' Yellow; Row 2 places 'A' in exact position",
      output: "On-screen 'A' key upgrades permanently from Yellow to Green.",
      description: "Keyboard colors track your highest known certainty across all submitted rows."
    }
  ],
  faq: [
    {
      question: "How are duplicate letters handled in Word Guess?",
      answer: "Word Guess uses a two-pass evaluator that credits exact positional matches before awarding misplaced hints up to the letter's remaining frequency in the target word."
    },
    {
      question: "Which words are included in the puzzle?",
      answer: "Each round picks a 5-letter word at random from the built-in offline word bank compiled into the browser bundle."
    },
    {
      question: "Where are my streaks and guess distribution stored?",
      answer: "Statistics are saved locally in IndexedDB inside your browser. Clearing site data resets your streak counters."
    },
    {
      question: "Can I play with a physical keyboard as well as touch?",
      answer: "Yes. Type A–Z letters, Backspace to delete, and Enter to submit guesses, or tap the on-screen keyboard on mobile devices."
    },
    {
      question: "Does Word Guess require an internet connection?",
      answer: "No. Once the page loads, every word selection, guess validation, and stat update runs 100% locally with zero network requests."
    }
  ],
  useCases: [
    "Taking a quick 3-minute mental break between coding or writing sessions without leaving the browser.",
    "Testing systematic information-gain opening words and letter elimination strategies offline.",
    "Studying two-pass frequency matching algorithms in interactive puzzle UI design."
  ],
  commonErrors: [
    {
      error: "Shake animation on Enter with a short word",
      fix: "Ensure all 5 tiles in the current row are filled before pressing Enter."
    },
    {
      error: "Guess rejected as not in word list",
      fix: "Only words present in the built-in 5-letter bank are accepted as guesses; try another common English word."
    }
  ],
  alternatives: ["Memory Match", "Color Match", "Tic-Tac-Toe"]
};
