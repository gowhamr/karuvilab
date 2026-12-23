import { ToolEntry } from '../types';

export const reversePagesTool: ToolEntry = {
  id: 'reverse-pages',
  name: 'Reverse PDF Pages',
  desc: 'Flip the entire page order of any PDF from last to first automatically and preview or download changes locally in your browser.',
  href: '/pdf-tools/reverse-pages/',
  category: 'pdf',
  subCategory: 'Organize & Edit',
  icon: '🔄',
  color: '#B91C1C',
  status: 'stable',
  related: ['reorder-pages', 'remove-pages', 'split-pdf', 'rotate-pdf'],
  keywords: ['reverse pdf', 'reverse page order', 'flip pages'],
  input: 'pdf',
  output: 'pdf',
  requiresNetwork: false
};
