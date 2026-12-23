import { ToolEntry } from '../types';

export const taskReminder: ToolEntry = {
  "id": "task-reminder",
  "name": "Task Reminder",
  "desc": "Manage a private to-do list with due dates, overdue alerts, completion filters, and browser reminders stored locally on your device.",
  "href": "/utilities/task-reminder/",
  "category": "utilities",
  "status": "stable",
  "input": "text",
  "output": "none",
  "related": [
    "calendar",
    "notes",
    "pomodoro-timer"
  ],
  "keywords": [
    "task reminder",
    "todo list",
    "overdue alerts",
    "local tasks",
    "productivity"
  ],
  "requiresNetwork": false
};
