import { ToolContent } from '../../registry/types';

export const ticTacToe: ToolContent = {
  detailedDescription: `
# Tic-Tac-Toe: Local Pass-and-Play & Minimax Game-Tree AI

Tic-Tac-Toe (Noughts and Crosses) is a classic 3×3 strategy game featuring both **2-Player Pass-and-Play (PvP)** and an adjustable **Minimax AI opponent** (\`Easy\`, \`Medium\`, and \`Hard\`).

---

## Depth-Limited Minimax Search Engine

Because a 3×3 Tic-Tac-Toe board has at most ` + "`9! = 362,880`" + ` possible game states, a browser can evaluate future moves instantaneously using the **Minimax algorithm**:
- **Hard (Depth 9):** Searches all remaining permutations to the terminal leaf. Every forced win yields ` + "`+10 - depth`" + `, faster losses are penalized at ` + "`depth - 10`" + `, and optimal play guarantees at least a draw.
- **Medium (Depth 4, 20% randomness)** & **Easy (Depth 2, 40% randomness):** Limit lookahead depth and inject controlled imperfections so learners and casual players can spot forks and win lines.

All win/draw checks run across the 8 winning lines instantaneously in client memory, with your cumulative **X / Draw / O** scoreboard persisted in browser IndexedDB (` + "`karuvi.breaktime.ttt.scores`" + `).
`,
  howTo: [
    "Choose Vs AI or 2-Player mode from the workspace controls, and select Easy, Medium, or Hard if facing the computer.",
    "Click or tap any empty cell on the 3×3 grid to place your X mark (or pass turns between X and O in 2-Player mode).",
    "Watch the instant highlight across any completed row, column, or diagonal win line.",
    "Start the next round immediately or reset the local X / Draws / O scoreboard persisted in IndexedDB."
  ],
  examples: [
    {
      label: "Corner Fork Strategy vs. Medium AI",
      input: "Play X in top-left corner, center, or opposite corner against a non-optimal reply",
      output: "Creates two simultaneous winning lines so O can only block one.",
      description: "Double-threat forks win cleanly against Easy/Medium lookahead limits."
    },
    {
      label: "Optimal Opening Response vs. Hard AI",
      input: "Place X in any corner on move 1 with AI on Hard (depth 9)",
      output: "AI claims center cell (4) to neutralize corner-fork setups.",
      description: "Full Minimax evaluates that conceding center after a corner opening loses."
    },
    {
      label: "Pass-and-Play Tabletop Scoreboard",
      input: "Switch mode to 2-Player and play quick best-of-5 rounds",
      output: "Tracks X, Draws, and O counts locally across rounds without refresh.",
      description: "Great for quick desk rounds offline with zero setup."
    }
  ],
  faq: [
    {
      question: "Can I beat the Hard AI in Tic-Tac-Toe?",
      answer: "On Hard difficulty, the AI runs full depth-9 Minimax evaluation with zero randomness—if you play optimally too, games end in a draw rather than a win."
    },
    {
      question: "How do Easy and Medium difficulties differ?",
      answer: "Easy caps search at depth 2 with a 40% random move chance, while Medium searches to depth 4 with 20% randomness so players can create winning forks."
    },
    {
      question: "Does 2-Player mode require two devices?",
      answer: "No. Pass-and-Play (2P) alternates X and O turns right on the same screen."
    },
    {
      question: "Where are my X, O, and Draw scores stored?",
      answer: "Your scoreboard is saved locally in your browser's IndexedDB under karuvi.breaktime.ttt.scores and never uploaded."
    },
    {
      question: "Can I play Tic-Tac-Toe completely offline?",
      answer: "Yes. Once loaded, the Minimax AI, board state, and scoreboard operate purely inside your browser."
    }
  ],
  useCases: [
    "Understanding game-tree search and depth-scored Minimax payoffs hands-on.",
    "Playing fast offline 2-player desk rounds without paper or internet access.",
    "Practicing fork openings and defensive center/corner theory against difficulty tiers."
  ],
  commonErrors: [
    {
      error: "AI appears impossible to beat",
      fix: "Switch AI difficulty from Hard (depth 9 perfect Minimax) to Medium or Easy to allow human win paths."
    },
    {
      error: "Scoreboard carries over between sessions",
      fix: "Use the Reset Scores control when starting a fresh match tally against a new opponent."
    }
  ],
  alternatives: ["Memory Match", "2048", "Sudoku"]
};
