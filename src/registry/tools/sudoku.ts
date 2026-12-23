import { ToolEntry } from '../types';

export const sudoku: ToolEntry = {
  id: 'sudoku',
  name: 'Sudoku',
  desc: 'Solve 9x9 Sudoku puzzles across multiple difficulties in your browser with conflict checks, candidate hints, and local best times.',
  href: '/break-time-tools/sudoku/',
  category: 'break-time',
  icon: null,
  color: '#8B5CF6',
  featured: false,
  popular: false,
  status: 'stable',
  lastAdded: '2026-07-11',
  keywords: ['sudoku', 'number puzzle', 'logic game', 'brain training', 'puzzle', 'offline'],
  input: 'none',
  output: 'none',
  related: ['game-2048', 'memory-match', 'word-guess'],
  subCategory: 'Puzzles',
  requiresNetwork: false,
  difficulty: 'intermediate',
  priority: 0.8,
  schemaType: 'WebApplication',
};
