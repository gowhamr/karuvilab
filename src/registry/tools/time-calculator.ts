import { ToolEntry } from '../types';

export const timeCalculator: ToolEntry = {
  "id": "time-calculator",
  "name": "Time Calculator",
  "desc": "Calculate elapsed intervals, sum timesheet durations, and add or subtract hours with overnight rollover and decimal hours offline.",
  "href": "/calculators/time-calculator/",
  "category": "calculators",
  "subCategory": "Date & Time",
  "keywords": [
    "time",
    "duration",
    "hours",
    "minutes",
    "time difference",
    "add time",
    "timesheet",
    "overnight shift"
  ],
  "difficulty": "beginner",
  "searchIntent": "transactional",
  "priority": 0.8,
  "schemaType": "WebApplication",
  "related": [
    "date-calculator",
    "age-calculator",
    "work-hours",
    "stopwatch"
  ],
  "status": "stable",
  "lastUpdated": "2026-08-25"
};
