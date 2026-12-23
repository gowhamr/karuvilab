import { ToolEntry } from '../types';

export const fakeDataGenerator: ToolEntry = {
  "id": "fake-data-generator",
  "name": "Fake Data Generator",
  "desc": "Generate up to 2,000 mock records with names, emails, IPs, and financial fields, then export as JSON, CSV, or SQL locally in your browser.",
  "href": "/developer-tools/fake-data-generator/",
  "category": "developer",
  "subCategory": "Generators",
  "output": ["json", "csv", "sql"],
  "keywords": [
    "fake data",
    "mock data",
    "generator",
    "csv",
    "json",
    "sql"
  ],
  "difficulty": "intermediate",
  "searchIntent": "transactional",
  "priority": 0.8,
  "popular": true,
  "status": "new",
  "schemaType": "WebApplication"
};
