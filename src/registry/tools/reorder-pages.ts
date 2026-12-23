import { ToolEntry } from '../types';

export const reorderPagesTool: ToolEntry = {
  id: 'reorder-pages',
  name: 'Reorder PDF Pages',
  desc: 'Drag and drop PDF page thumbnails to rearrange document order, rotate pages, or delete extras locally inside your browser.',
  href: '/pdf-tools/reorder-pages/',
  category: 'pdf',
  subCategory: 'Organize & Edit',
  icon: '🔃',
  color: '#B91C1C',
  status: 'stable',
  related: ['reverse-pages', 'remove-pages', 'merge-pdf', 'split-pdf'],
  keywords: ['reorder pdf pages', 'change page order', 'move pages'],
  input: 'pdf',
  output: 'pdf',
  requiresNetwork: false
};
