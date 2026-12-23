import { ToolContent } from '../../registry/types';

export const minesweeper: ToolContent = {
  detailedDescription: `
# Minesweeper: Safe First-Click Initialization & Flood-Fill Search

Minesweeper pairs clean deductive logic with two classic computer science algorithms: **Lazy Board Initialization** and **Flood Fill (Depth-First Search)**.

---

## Safe First Click via Lazy Initialization

If mines were scattered before your first click, opening a new board would occasionally end on move one through pure luck. Instead, this browser implementation delays mine placement until after your opening move:
1. You click your first square at \`(row, col)\`.
2. Only then does the generator place bombs across the grid while excluding \`(row, col)\` and all 8 surrounding neighbors.
3. Every remaining square computes its adjacent mine count (\`0–8\`), ensuring a clean starting clearing.

---

## Cascading Empty Zones with Flood Fill

Clicking a square with zero adjacent mines opens entire safe islands at once via **Flood Fill**: each revealed \`0\` square recursively expands across its unrevealed neighbors until it meets numbered perimeter cells (\`neighborMines > 0\`).

Choose **Easy (9×9, 10 mines)**, **Medium (16×16, 40 mines)**, or **Hard (16×30, 99 mines)**—with mobile-friendly 44px touch targets, a Flag Mode toggle alongside right-click flagging, and IndexedDB best-time tracking.
`,
  howTo: [
    "Choose Easy (9×9), Medium (16×16), or Hard (16×30) from the workspace tabs.",
    "Click or tap any square to make a guaranteed-safe opening move and reveal surrounding numbers.",
    "Right-click (or toggle Flag Mode on touch screens) to mark suspected mine locations before sweeping neighbors.",
    "Reveal all non-mine cells cleanly to record a new best completion time in local storage."
  ],
  examples: [
    {
      label: "1-2 Edge Deduction Pattern",
      input: "Three hidden squares border numbers [1, 2, 1] along a revealed wall",
      output: "Outer squares under the two 1s contain mines; the center square is safe.",
      description: "Satisfying both adjacent constraints proves which tiles must hold mines without guessing."
    },
    {
      label: "Guaranteed-Safe 3×3 Opening",
      input: "First click on cell (4, 4) in a 9×9 Easy game",
      output: "Cell (4, 4) opens with 0 mines in its 3×3 neighborhood and triggers Flood Fill.",
      description: "Lazy mine generation prevents unfair first-click losses."
    },
    {
      label: "Mobile Touch Flagging",
      input: "Enable Flag Mode toggle, tap suspect cell, then turn Flag Mode off",
      output: "Taps place/remove flags cleanly without needing a desktop right-click.",
      description: "Designed with 44×44px cells for thumb accuracy on mobile screens."
    }
  ],
  faq: [
    {
      question: "Can I lose on my very first click?",
      answer: "No. Mines are placed lazily after your first click, and the clicked square plus its 8 immediate neighbors are guaranteed mine-free."
    },
    {
      question: "How do I place flags on a phone or trackpad without right-click?",
      answer: "Enable the Flag Mode button above the board so regular taps toggle mine flags instead of revealing squares."
    },
    {
      question: "How many mines are on each difficulty?",
      answer: "Easy has 10 mines on a 9×9 board, Medium has 40 mines on 16×16, and Hard has 99 mines on a 16×30 grid."
    },
    {
      question: "Where are my fastest sweep times stored?",
      answer: "Personal best times per difficulty are stored locally in your browser's IndexedDB with zero external analytics."
    },
    {
      question: "Does Minesweeper work offline?",
      answer: "Yes. Board generation, flood-fill expansion, timer ticks, and best scores execute 100% locally in the browser."
    }
  ],
  useCases: [
    "Training pattern recognition and constraint elimination across standard 9×9 to 16×30 boards.",
    "Testing Depth-First Search flood fill and grid neighbor indexing visually.",
    "Playing ad-free Minesweeper offline with full touch support on mobile devices."
  ],
  commonErrors: [
    {
      error: "Tapping a cell accidentally triggers a flag instead of revealing it",
      fix: "Check whether the Flag Mode toggle is currently active above the board and switch it back to Reveal."
    },
    {
      error: "Board feels finished but win state has not triggered yet",
      fix: "Verify every non-mine square is revealed—flagging all mines alone does not end the round if safe tiles remain covered."
    }
  ],
  alternatives: ["Sudoku", "2048", "Memory Match"]
};
