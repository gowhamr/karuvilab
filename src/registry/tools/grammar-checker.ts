import { ToolEntry } from '../types';

export const grammarChecker: ToolEntry = {
  id: "grammar-checker",
  name: "Grammar & Spell Checker",
  desc: "Check spelling, basic grammar rules, passive voice, filler words, and readability privately in your browser with personal dictionary support.",
  href: "/utilities/grammar-checker/",
  category: "utilities",
  status: "stable",
  lastAdded: "2026-07-19",
  keywords: [
    "grammar checker",
    "spell checker",
    "passive voice checker",
    "readability score",
    "proofreading",
    "offline"
  ],
  input: "text",
  output: "text",
  related: ["markdown", "word-counter", "text-utility"],
  subCategory: "Text",
  requiresNetwork: false
};
