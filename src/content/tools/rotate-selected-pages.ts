import { ToolContent } from '../../registry/types';

export const rotateSelectedPages: ToolContent = {
  detailedDescription: `
<p>The <strong>Rotate Selected Pages</strong> tool lets you visually pick specific pages inside a PDF thumbnail grid and apply a 90° clockwise rotation to just your selected pages while leaving the rest of the document untouched.</p>

<p>Powered by local <code>PDF.js</code> previews and background Web Worker serialization via <code>pdf-lib</code>, selective page rotation updates orientation metadata losslessly with zero file uploads or account barriers.</p>
`,
  howTo: [
    "Upload your PDF to display interactive page thumbnails in the grid.",
    "Click one or more sideways page cards to toggle their selection highlight.",
    "Click Rotate Selected to spin all highlighted pages by +90° clockwise (click again for 180° or 270°).",
    "Click Export Rotated PDF to save your updated document locally.",
  ],
  examples: [
    {
      label: "Batch-Fix Mixed Sideways Exhibits",
      input: "20-page binder; select pages 4, 9, and 15 -> Rotate Selected",
      output: "Selected exhibits upright while pages 1–3, 5–8, and 10–14 stay 0°",
      description: "Saves repetitive single-page clicking in large packets.",
    },
    {
      label: "Turn Landscape Diagrams 270°",
      input: "Select diagram page -> click Rotate Selected three times",
      output: "Clean 270° rotation previewed live prior to download",
      description: "Instant visual confirmation before exporting.",
    },
    {
      label: "Rotate Two Cover Maps Simultaneously",
      input: "Select pages 2 and 3 -> Clear / Reselect",
      output: "Independent selection control with instant reset",
      description: "Selection state clears cleanly anytime via Clear.",
    },
  ],
  faq: [
    {
      question: "How does Rotate Selected Pages differ from Rotate PDF?",
      answer: "Rotate Selected Pages provides a multi-select grid so you can select multiple specific pages at once and rotate them together with one click.",
    },
    {
      question: "Does it modify image resolution or selectable text?",
      answer: "No. Page content remains lossless; only the page orientation metadata updates.",
    },
    {
      question: "Are my documents sent to a backend server?",
      answer: "No. All rendering and PDF export stay inside browser memory.",
    },
    {
      question: "Can I deselect all pages cleanly?",
      answer: "Yes. Click Clear next to Rotate Selected or click an active page again to deselect it.",
    },
    {
      question: "Does it work offline?",
      answer: "Yes. Once loaded, all previews and exports function without internet access.",
    },
  ],
  useCases: [
    "Correcting scattered landscape forms inside legal or engineering binders.",
    "Fixing specific sideways scans in multi-page insurance submissions.",
    "Previewing orientation alignment visually before distributing reports.",
  ],
  commonErrors: [
    {
      error: "Encrypted PDF Cannot Load",
      fix: "Unlock encrypted PDFs first so pages can be read and rotated.",
    },
  ],
  alternatives: ["Rotate PDF", "Reorder PDF Pages", "Remove PDF Pages"],
};
