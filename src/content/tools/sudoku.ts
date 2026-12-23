import { ToolContent } from '../../registry/types';

export const sudoku: ToolContent = {
  detailedDescription: `
# Sudoku: Constraint Satisfaction, Notes & Local Best Times

Sudoku is a 9×9 logic puzzle rooted in **Constraint Satisfaction Problems (CSP)**. Every solved grid obeys three strict uniqueness rules: each row, each column, and each 3×3 sub-grid must contain digits 1 through 9 with zero duplicates.

---

## Puzzle Generation & Algorithmic Complexity

Enumerating every valid 9×9 grid blindly would span roughly \`6.67 × 10²¹\` combinations. Instead, puzzle solvers use **Backtracking (Depth-First Search with constraint pruning)** to abandon dead ends early, and puzzle generators transform a valid solved board through band-and-stack permutations plus digit relabeling.

In this browser edition:
- **Randomized Permutation Generator:** Swaps digits 1–9 and permutes rows and columns inside valid 3×3 blocks before carving out clues (` + "`35`" + ` blanks on Easy, ` + "`45`" + ` on Medium, and ` + "`54`" + ` on Hard).
- **Candidate Pencil Notes:** Toggle Notes mode to mark multiple candidates inside any blank cell.
- **Conflict Highlights, Undo & Hints:** Instant row/column/box duplicate feedback, step-by-step undo, one-click board check, and on-demand cell hints—all running offline with best times persisted in IndexedDB.
`,
  howTo: [
    "Pick Easy, Medium, or Hard difficulty from the top workspace tabs to generate a fresh 9×9 board.",
    "Click any empty square (or navigate with keyboard controls) and enter a digit 1–9 from the number pad or keyboard.",
    "Toggle Pencil Notes mode when narrowing down candidate digits inside tricky boxes before committing values.",
    "Use Check to inspect remaining blanks or conflicts, Undo to revert mistakes, and Hint to reveal a single correct cell."
  ],
  examples: [
    {
      label: "Naked Single Deduction",
      input: "Row 1 contains 1,2,3,4,5,6,7,8 with one blank at column 9",
      output: "Column 9 resolves deterministically to 9.",
      description: "Satisfying row uniqueness immediately fills the sole missing candidate."
    },
    {
      label: "Conflict Verification on Check",
      input: "Place duplicate 4 in the same 3×3 block and press Check",
      output: "Status banner reports remaining blanks/conflicts and highlights conflicting coordinates.",
      description: "Prevents carrying silent constraint violations deep into a medium or hard solve."
    },
    {
      label: "Pencil-Mark Elimination",
      input: "Mark candidates {2, 7} in two squares of box 5; box neighbor reveals 2",
      output: "Eliminate 2 from notes and place 7 safely.",
      description: "Candidate notes prevent guesswork on 54-blank Hard boards."
    }
  ],
  faq: [
    {
      question: "How are new Sudoku puzzles generated offline?",
      answer: "Each new game shuffles digits 1–9 and permutes rows and columns within valid 3×3 blocks of a solved template, then removes 35, 45, or 54 clues depending on difficulty."
    },
    {
      question: "What does the Check button do?",
      answer: "Check scans the entire 9×9 grid for duplicate values across rows, columns, and 3×3 sub-grids and displays a clear status summary."
    },
    {
      question: "Can I use keyboard keys to solve faster?",
      answer: "Yes. Select a cell and press number keys 1–9 to place values or Backspace/Delete to clear non-clue squares."
    },
    {
      question: "Are given starter numbers locked against accidental edits?",
      answer: "Yes. Initial clue cells are read-only so you can never overwrite or erase the puzzle's fixed givens."
    },
    {
      question: "Where are my fastest completion times saved?",
      answer: "Best completion times per difficulty are stored locally in browser IndexedDB without any external tracking."
    }
  ],
  useCases: [
    "Practicing systematic constraint elimination and deductive scanning offline.",
    "Using pencil candidate notes on Hard 54-blank puzzles without printing paper sheets.",
    "Explaining Constraint Satisfaction and Backtracking search concepts alongside a live grid."
  ],
  commonErrors: [
    {
      error: "Typing a number changes nothing on a cell",
      fix: "Initial dark-styled clue cells are locked; select an editable blank cell before entering digits."
    },
    {
      error: "Conflict indicator stays red after filling the board",
      fix: "Press Check to verify every row, column, and 3×3 box for duplicate digits and clear the conflicting cell."
    }
  ],
  alternatives: ["Minesweeper", "2048", "Word Guess"]
};
