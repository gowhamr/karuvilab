import { ToolEntry } from '../types';

export const removePagesTool: ToolEntry = {
  id: 'remove-pages',
  name: 'Remove PDF Pages',
  desc: 'Inspect PDF thumbnails visually and delete unwanted pages cleanly before exporting a trimmed PDF locally in your browser.',
  href: '/pdf-tools/remove-pages/',
  category: 'pdf',
  subCategory: 'Organize & Edit',
  icon: '🗑️',
  color: '#B91C1C',
  status: 'stable',
  related: ['split-pdf', 'reorder-pages', 'delete-blank-pages', 'compress-pdf'],
  keywords: ['remove pdf pages', 'delete pdf pages', 'extract'],
  input: 'pdf',
  output: 'pdf',
  requiresNetwork: false
};
