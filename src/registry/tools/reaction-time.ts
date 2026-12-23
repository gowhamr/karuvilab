import { ToolEntry } from '../types';

export const reactionTime: ToolEntry = {
  id: 'reaction-time',
  name: 'Reaction Time Test',
  desc: 'Measure your visual reaction speed in milliseconds across randomized delays in the browser with attempt history and average latency stats.',
  href: '/break-time-tools/reaction-time/',
  category: 'break-time',
  icon: null,
  color: '#8B5CF6',
  featured: false,
  popular: false,
  status: 'stable',
  lastAdded: '2026-07-10',
  keywords: ['reaction time', 'reflexes', 'speed', 'test', 'brain game', 'cognitive'],
  input: 'none',
  output: 'none',
  related: ['color-match', 'tic-tac-toe', 'snake-game'],
  subCategory: 'Skill Tests',
  requiresNetwork: false,
  difficulty: 'beginner',
  priority: 0.8,
  schemaType: 'WebApplication',
};
