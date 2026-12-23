import { ToolEntry } from '../types';

export const chartGenerator: ToolEntry = {
  "id": "chart-generator",
  "name": "Chart & Graph Generator",
  "desc": "Build bar, line, area, pie, and doughnut charts in your browser from CSV or manual data with custom palettes and instant SVG or PNG export.",
  "href": "/productivity/chart-generator/",
  "category": "productivity",
  "subCategory": "Visualization",
  "keywords": [
    "chart",
    "graph",
    "bar chart",
    "pie chart",
    "line graph",
    "data visualization"
  ],
  "difficulty": "intermediate",
  "searchIntent": "transactional",
  "priority": 0.8,
  "status": "stable",
  "input": "csv",
  "output": "image",
  "related": ["json-to-csv", "csv-to-json", "excel-viewer", "word-counter"],
  "schemaType": "WebApplication"
};
