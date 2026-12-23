import { ToolEntry } from '../types';

export const stockAverageCalculator: ToolEntry = {
  "id": "stock-average-calculator",
  "name": "Stock Average Calculator",
  "desc": "Calculate weighted average buy price, total shares, and total investment cost across multiple stock purchase orders in browser.",
  "href": "/calculators/stock-average-calculator/",
  "category": "calculators",
  "subCategory": "Financial",
  "keywords": [
    "stock",
    "average",
    "buy price",
    "trading",
    "investing"
  ],
  "difficulty": "beginner",
  "status": "stable",
  "related": ["sip-calculator", "lumpsum-calculator", "cagr-calculator", "percentage-calculator"],
  "searchIntent": "transactional",
  "schemaType": "WebApplication"
};
