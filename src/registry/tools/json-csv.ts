import { ToolEntry } from '../types';

export const jsonCsv: ToolEntry = {
  "id": "json-csv",
  "name": "JSON ↔ CSV",
  "desc": "Convert JSON arrays to CSV and CSV rows to JSON with proper comma and quote escaping—fast, private, and completely offline in your browser.",
  "href": "/developer-tools/json-csv/",
  "category": "developer",
  "subCategory": "Converters",
  "input": ["json", "csv"],
  "output": ["json", "csv"],
  "keywords": [
    "json",
    "csv",
    "convert"
  ],
  "difficulty": "intermediate",
  "searchIntent": "transactional",
  "priority": 0.8,
  "popular": true,
  "icon": "",
  "related": [
    "json-formatter",
    "unit-converter"
  ],
  "status": "stable"
};
