import { ToolContent } from '../../registry/types';

export const snakeGame: ToolContent = {
  detailedDescription: `
# Retro Snake: Buffered Input Queues, Portals & Timed Power-Ups

Snake is a grid-based arcade game built on a 20×20 HTML5 Canvas with buffered directional input, optional edge wrap-around, random portals, timed power-ups, Boss Mode, and unlockable visual themes.

---

## Buffered Input Queue (Preventing 180-Degree Self-Collisions)

In naive grid games, pressing two arrow keys faster than a single tick interval (\`60ms–140ms\`) can overwrite the queued direction into the opposite axis, causing accidental self-collision inside the snake's own neck.

To keep fast corner turns responsive and fair, this implementation buffers up to two turns in an ordered input queue and checks every incoming direction against the last queued turn—never allowing immediate 180° reversals.

---

## Gameplay Mechanics Built Into This Canvas Engine

- **Speed Modes:** Choose between Slow (\`140ms\`), Medium (\`90ms\`), and Fast (\`60ms\`) tick intervals.
- **Wrap Walls & Portals:** Toggle wall wrapping before starting, and watch for paired portal tiles that teleport your head across the board.
- **Golden Apples & Aging Hazards:** Golden items add bonus points and two segments; normal apples age after 12 seconds into a skull hazard and despawn at 18 seconds.
- **Power-Ups & Boss Mode:** Collect Magnet, Shield (Invincible), Speed Boost, Shrink, Fire, or Ice effects—helpful when enabling the optional hunting Boss snake.
- **Local Coin Shop:** Earn coins on food/boss captures to unlock Classic, Cyber Neon, Retro Green, and Zen Garden palettes saved in IndexedDB.
`,
  howTo: [
    "Choose your speed (Slow, Medium, or Fast) and toggle Wrap Walls or Boss Mode before starting a run.",
    "Press Start (or Space) and steer using Arrow keys, WASD, or touch swipes and the mobile directional pad.",
    "Eat apples before they expire at 12 seconds into hazards, collect timed power-ups, and use portals to reposition quickly.",
    "Open the coin shop between runs to unlock and switch canvas themes using coins earned from your scores."
  ],
  examples: [
    {
      label: "Fast Double-Turn Cornering",
      input: "Moving Right, tap Up then Left within 50ms",
      output: "Snake steps Up on the next tick and Left on the following tick without self-collision.",
      description: "The 2-turn input queue preserves rapid keystrokes safely across slow or medium tick intervals."
    },
    {
      label: "Fire Power-Up vs. Boss Snake",
      input: "Enable Boss Mode, pick up Fire power-up, collide with Boss head",
      output: "Boss respawns and awards +50 score and +50 coins.",
      description: "Timed 10-second power-ups turn defensive obstacles into scoring opportunities."
    },
    {
      label: "Unlocked Theme Persistence",
      input: "Spend 50 coins to unlock Cyber Neon",
      output: "Board redraws with neon cyan/magenta palette and remembers unlock in IndexedDB.",
      description: "High scores, coin balance, unlocked themes, and active theme persist across reloads locally."
    }
  ],
  faq: [
    {
      question: "How do I pause or resume during a game?",
      answer: "Press the Spacebar or click the Pause/Resume button in the header whenever you are not focused on another control button."
    },
    {
      question: "Why did an apple turn into a skull symbol?",
      answer: "Normal apples remain safe for 12 seconds. Past 12 seconds they become hazardous (fatal unless Invincible) and despawn completely at 18 seconds."
    },
    {
      question: "What does Boss Mode add?",
      answer: "Boss Mode spawns an autonomous hunting red snake that grows as your score rises. Avoid it—or freeze it with Ice and eliminate it with Fire."
    },
    {
      question: "Where are my coins, best score, and unlocked themes stored?",
      answer: "Everything is stored locally in your browser's IndexedDB. Nothing is sent to a remote server."
    },
    {
      question: "Can I play on touchscreens without a keyboard?",
      answer: "Yes. Swipe anywhere on the board or use the mobile directional arrow buttons shown below the canvas on small viewports."
    }
  ],
  useCases: [
    "Practicing fast reflex cornering during short desk breaks with zero account signup.",
    "Inspecting HTML5 Canvas 2D rendering loops decoupled from React component reconciliation.",
    "Trying optional arcade modifiers like Boss Mode, portals, and wrap-around edges offline."
  ],
  commonErrors: [
    {
      error: "Toggle buttons for Wrap Walls or Boss Mode appear disabled",
      fix: "Finish, pause-reset, or wait until the current round reaches Game Over—mode switches are locked mid-run."
    },
    {
      error: "Instant collision when grabbing a flashing apple",
      fix: "Check whether the apple timer ring passed 12 seconds and switched to a skull hazard before entering its square."
    }
  ],
  alternatives: ["2048", "Reaction Time Test", "Tic-Tac-Toe"]
};
