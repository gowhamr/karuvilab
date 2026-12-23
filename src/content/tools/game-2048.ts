import { ToolContent } from '../../registry/types';

export const game2048: ToolContent = {
  detailedDescription: `
# 2048: Sliding-Tile Merge Rules & 5-Step Undo History

2048 is a 4×4 sliding-tile arithmetic puzzle. Each swipe or directional key slides every tile as far as possible across rows or columns, combining equal adjacent pairs once per turn toward the 2048 goal tile and beyond.

---

## Deterministic Row Compression & Spawn Probability

A common subtlety in 2048 clones is preventing **chain merges** in a single move—for example, sliding \`[2, 2, 4, 0]\` left should produce \`[4, 4, 0, 0]\`, *not* \`[8, 0, 0, 0]\`.

This implementation executes a clean three-stage move pipeline:
1. **Filter & Merge Once:** Remove empty slots, pair identical neighbors left-to-right advancing the pointer by two after each merge, and sum merged values into your score.
2. **Board-Change Check:** Compare the post-slide grid against the prior board—if no tile moved or merged, no random tile spawns.
3. **Random Tile Spawn:** Insert a new \`2\` (90% probability) or \`4\` (10% probability) into a uniformly chosen empty coordinate, and save up to 5 previous turns in Undo history.
`,
  howTo: [
    "Use Arrow keys, WASD, touch swipes, or the mobile directional buttons to slide all tiles in one direction.",
    "Combine equal adjacent tiles (2+2 -> 4, 4+4 -> 8) while keeping your highest-value tile anchored in one corner.",
    "Press Undo (up to 5 recent moves) if a forced directional slide traps small tiles behind large ones.",
    "Keep building past 2048 or press New Game anytime; your highest local score stays saved in IndexedDB."
  ],
  examples: [
    {
      label: "Single-Pass Row Merge (No Chain Collapsing)",
      input: "Row [2, 2, 4, 0] swiped Left",
      output: "Row becomes [4, 4, 0, 0] (+4 points added).",
      description: "Each merged pair locks for the rest of that turn so [2, 2, 4] merges into two 4s rather than jumping straight to 8."
    },
    {
      label: "Invalid No-Op Move Guard",
      input: "Press Left when all tiles are already packed tight on the left with no matching pairs",
      output: "Board stays unchanged and no new tile spawns.",
      description: "Prevents losing space on no-op directional presses."
    },
    {
      label: "Corner Snake Monotonicity",
      input: "Anchor 1024 in top-left, 512 beside it, 256 next along row 1",
      output: "Descending chain collapses cleanly into 2048 along a single edge.",
      description: "Keeping row 1 ordered avoids orphaned low tiles blocking large merges."
    }
  ],
  faq: [
    {
      question: "How many moves can I revert with Undo?",
      answer: "This 2048 edition keeps up to 5 previous board states and scores in memory so you can step back out of misclicks."
    },
    {
      question: "What are the spawn odds for new tiles?",
      answer: "After any valid slide or merge, one empty cell receives a 2 tile 90% of the time or a 4 tile 10% of the time."
    },
    {
      question: "Does pressing an arrow key that moves zero tiles spawn a tile?",
      answer: "No. If a direction causes neither movement nor merges, the turn is ignored cleanly."
    },
    {
      question: "Can I keep playing after reaching the 2048 tile?",
      answer: "Yes. Reaching 2048 unlocks a victory banner while allowing endless merges if open moves remain."
    },
    {
      question: "Is my best score stored privately?",
      answer: "Yes. Only your personal best score is persisted in browser IndexedDB under a local key with zero network uploads."
    }
  ],
  useCases: [
    "Training monotonic corner-stacking strategy during short offline breaks.",
    "Testing immutable 4×4 matrix transformations and React state undo stacks.",
    "Playing crisp touch- and keyboard-accessible 2048 without ads or trackers."
  ],
  commonErrors: [
    {
      error: "Undo button appears disabled",
      fix: "Undo becomes active after at least one valid move is recorded, up to the last 5 turns."
    },
    {
      error: "High-value corner tile drifts out of the corner",
      fix: "Avoid swiping away from your anchor corner unless row 1 is completely filled with 4 non-merging tiles."
    }
  ],
  alternatives: ["Sudoku", "Minesweeper", "Tic-Tac-Toe"]
};
