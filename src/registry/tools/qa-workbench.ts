import { ToolEntry } from "../types";

export const qaWorkbench: ToolEntry = {
  id: "qa-workbench",
  name: "QA Workbench",
  desc: "All-in-one developer QA suite with browser API request testing, regex matching, JSON formatting, and text diff comparison in one workspace.",
  href: "/developer-tools/qa-workbench/",
  category: "developer",
  icon: null,
  color: null,
  featured: true,
  popular: false,
  status: "stable",
  lastAdded: "2026-07-25",
  keywords: ["qa", "workbench", "testing", "regex", "diff", "json", "api tester"],
  input: "text",
  output: "text",
  difficulty: "intermediate",
  subCategory: "Developer",
  related: ["regex-tester", "json-formatter", "diff-checker", "log-analyzer"],
};
