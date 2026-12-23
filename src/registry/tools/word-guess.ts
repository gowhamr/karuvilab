import { ToolEntry } from '../types';

export const wordGuess: ToolEntry = {
  id: 'word-guess',
  name: 'Word Guess',
  desc: 'Guess the secret 5-letter word within 6 attempts using exact and misplaced letter hints, keyboard tracking, and local streak storage.',
  href: '/break-time-tools/word-guess/',
  category: 'break-time',
  icon: null,
  color: '#8B5CF6',
  featured: false,
  popular: false,
  status: 'stable',
  lastAdded: '2026-07-11',
  keywords: ['word guess', 'wordle', 'word game', 'puzzle', 'vocabulary', 'brain training', 'spelling', 'offline'],
  input: 'none',
  output: 'none',
  related: ['memory-match', 'color-match', 'tic-tac-toe'],
  subCategory: 'Word Games',
  requiresNetwork: false,
  difficulty: 'intermediate',
  priority: 0.8,
  schemaType: 'WebApplication',
};
