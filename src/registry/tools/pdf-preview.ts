import { ToolEntry } from '../types';

export const pdfPreview: ToolEntry = {
  id: 'pdf-preview',
  name: 'Preview PDF',
  desc: 'Preview PDF documents offline in your browser with page-by-page navigation, 50% to 300% zoom controls, and sandboxed canvas rendering.',
  href: '/pdf-tools/pdf-preview/',
  category: 'pdf',
  subCategory: 'View & Compare',
  input: 'pdf',
  output: 'none',
  keywords: ['preview', 'pdf', 'viewer', 'read pdf', 'pdf viewer'],
  related: ['pdf-editor', 'pdf-bookmarks', 'pdf-attachments'],
  status: 'new'
};
