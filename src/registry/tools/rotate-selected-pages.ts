import { ToolEntry } from '../types';

export const rotateSelectedPagesTool: ToolEntry = {
  id: 'rotate-selected-pages',
  name: 'Rotate Selected Pages',
  desc: 'Click individual PDF page thumbnails to select and rotate only specific pages cleanly without altering the rest of your file.',
  href: '/pdf-tools/rotate-selected-pages/',
  category: 'pdf',
  subCategory: 'Organize & Edit',
  icon: '⤵️',
  color: '#B91C1C',
  status: 'stable',
  related: ['rotate-pdf', 'reorder-pages', 'remove-pages', 'split-pdf'],
  keywords: ['rotate specific pages', 'rotate pdf pages', 'pdf page rotation'],
  input: 'pdf',
  output: 'pdf',
  requiresNetwork: false
};
