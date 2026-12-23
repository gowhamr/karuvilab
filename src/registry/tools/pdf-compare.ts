import { ToolEntry } from '../types';

export const pdfCompare: ToolEntry = {
  id: 'pdf-compare',
  name: 'Compare PDFs',
  desc: 'Compare text between two PDF files side-by-side or in unified diff view with character-level highlights and whitespace filtering locally.',
  href: '/pdf-tools/pdf-compare/',
  category: 'pdf',
  subCategory: 'View & Compare',
  input: 'pdf',
  output: 'none',
  keywords: ['compare', 'pdf', 'diff', 'difference', 'compare pdf', 'pdf diff'],
  related: ['diff-checker', 'merge-pdf', 'pdf-editor'],
  status: 'new'
};
