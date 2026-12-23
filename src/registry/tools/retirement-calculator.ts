import { ToolEntry } from '../types';

export const retirementCalculator: ToolEntry = {
  "id": "retirement-calculator",
  "name": "Retirement Planner",
  "desc": "Estimate the retirement corpus you need with inflation-adjusted monthly expenses, life expectancy, and post-retirement returns.",
  "href": "/calculators/retirement-calculator/",
  "category": "calculators",
  "subCategory": "Financial",
  "keywords": [
    "retirement",
    "planning",
    "pension",
    "corpus",
    "savings"
  ],
  "difficulty": "intermediate",
  "status": "stable",
  "related": ["swp-calculator", "sip-calculator", "ppf-calculator", "nps-calculator"],
  "searchIntent": "transactional",
  "schemaType": "WebApplication"
};
