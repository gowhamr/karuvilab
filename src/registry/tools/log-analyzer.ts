import { ToolEntry } from '../types';

export const logAnalyzer: ToolEntry = {
  "id": "log-analyzer",
  "name": "Log Analyzer",
  "desc": "Parse, filter by severity level, search key-value pairs, extract IP addresses, and inspect JSON server logs locally in browser.",
  "href": "/developer-tools/log-analyzer/",
  "category": "developer",
  "subCategory": "Analyzers & Viewers",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "difficulty": "beginner",
  "status": "stable",
  "keywords": [
    "log analyzer",
    "server logs",
    "json logs",
    "log parser",
    "developer"
  ],
  "input": null,
  "output": null,
  "related": ["regex-tester", "json-formatter", "diff-checker"],
  "requiresNetwork": false
};
