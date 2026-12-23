import { ToolContent } from '../../registry/types';

export const memoryMatch: ToolContent = {
  detailedDescription: `
# Memory Match: Visual Working-Memory Grids & Best-Move Tracking

Memory Match is a card-pair concentration game across three board sizes—**Easy (3×4, 6 pairs)**, **Medium (4×4, 8 pairs)**, and **Hard (5×4, 10 pairs)**—built to train visual recall offline with zero ads or timers pressuring setup.

---

## Fair Deck Shuffling & Lock Protection

Two technical details ensure crisp, glitch-free rounds:
- **Fisher-Yates Shuffle:** Decks are constructed from paired emoji tokens and shuffled uniformly via Fisher-Yates rather than biased sort comparators, ensuring every permutation is equally likely.
- **Flip-Animation Lock Guard:** While two non-matching cards pause face-up for \`600ms\` so your visual memory can register their positions, an interaction lock prevents accidental triple-clicks from breaking pair state.

The timer begins automatically on your very first card flip, updates a live progress bar as pairs resolve, and stores your lowest move count separately per difficulty in browser IndexedDB.
`,
  howTo: [
    "Pick Easy (3×4), Medium (4×4), or Hard (5×4) from the difficulty tabs at the top.",
    "Click or tap any face-down card to begin the timer and inspect its symbol.",
    "Flip a second card to search for its twin—matches lock open, while mismatches briefly stay visible for 600ms before flipping back.",
    "Match every pair in as few moves as possible to set a local personal best for that grid size."
  ],
  examples: [
    {
      label: "Easy 3×4 Warmup Grid",
      input: "Select EASY (3x4) -> 12 cards (6 pairs)",
      output: "Finish all pairs in 9 moves to establish an initial benchmark.",
      description: "Ideal quick round for scanning row-by-row spatial anchors."
    },
    {
      label: "Hard 5×4 Concentration Grid",
      input: "Select HARD (5x4) -> 20 cards (10 pairs)",
      output: "Separate personal-best move record saved for Hard difficulty.",
      description: "Each difficulty stores its own independent best-score key in IndexedDB."
    },
    {
      label: "Keyboard Accessibility Inspection",
      input: "Tab between cards and press Enter or Space",
      output: "Screen readers announce card state ('Face-down card' vs revealed symbol) with pressed states.",
      description: "Every card tile exposes explicit accessible labels and visible keyboard focus rings."
    }
  ],
  faq: [
    {
      question: "How many card pairs are in each difficulty?",
      answer: "Easy features 6 pairs (12 cards on a 3×4 grid), Medium has 8 pairs (16 cards on 4×4), and Hard has 10 pairs (20 cards on 5×4)."
    },
    {
      question: "Are best scores tracked separately per grid size?",
      answer: "Yes. Easy, Medium, and Hard each store their own lowest move count independently in IndexedDB."
    },
    {
      question: "When does the round timer start?",
      answer: "The timer stays paused at 00:00 until your very first card flip, so switching difficulties never costs you seconds."
    },
    {
      question: "Why can I not click a third card right after flipping two mismatches?",
      answer: "A brief 600ms inspection lock lets you memorize the second card's symbol before both mismatched cards flip face-down."
    },
    {
      question: "Does Memory Match send any game data off my device?",
      answer: "No. Deck shuffling, match checks, and IndexedDB high scores remain completely local in your browser."
    }
  ],
  useCases: [
    "Practicing short-term spatial recall across 12-, 16-, and 20-card grids during breaks.",
    "Evaluating Fisher-Yates uniform shuffling and async animation lock patterns in React.",
    "Accessible keyboard-navigable memory training for desktop and mobile touch devices."
  ],
  commonErrors: [
    {
      error: "Tapping fast feels unresponsive right after a mismatch",
      fix: "Wait 0.6 seconds for both mismatched cards to flip back before selecting the next pair."
    },
    {
      error: "High move counts on 5×4 Hard boards",
      fix: "Anchor newly seen cards mentally by row-and-column coordinates before flipping uncertain corner tiles."
    }
  ],
  alternatives: ["Word Guess", "Color Match", "Tic-Tac-Toe"]
};
