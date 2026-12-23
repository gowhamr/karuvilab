import { ToolContent } from '../../registry/types';

export const watermarkPdf: ToolContent = {
  detailedDescription: `
<p>The <strong>Watermark PDF</strong> tool stamps custom diagonal or angled <strong>text</strong> or <strong>PNG/JPG image</strong> watermarks across one or multiple PDF pages inside a batch queue directly in your browser. Confidential legal packets, invoices, and draft proposals remain on your device with zero uploads.</p>

<p>Inside the Web Worker, <code>pdf-lib</code> configures transparency (opacity), hex color, font size or image scale, and rotation transforms uniformly across every page, while preserving selectable PDF content underneath.</p>
`,
  howTo: [
    "Drop one or more PDF files (up to 100MB each) into the batch queue drop zone.",
    "Choose Text or Image watermark mode and enter your stamp phrase (such as CONFIDENTIAL or DRAFT) or upload a PNG/JPG logo.",
    "Customize opacity, font size or image scale, hex color, and rotation angle.",
    "Click Watermark All to process the batch locally and download each watermarked PDF.",
  ],
  examples: [
    {
      label: "Diagonal Draft Stamp on Proposals",
      input: "Text: DRAFT, Color: #cc0000, Opacity: 30%, Angle: 45°",
      output: "Watermarked PDF with semi-transparent diagonal draft stamp on all pages",
      description: "Clearly marks pre-approval drafts prior to client review.",
    },
    {
      label: "Brand Invoices with Company Logo",
      input: "Mode: Image (transparent PNG logo), Scale: 40%, Opacity: 20%",
      output: "Subtle centered company crest stamped across multi-page PDFs",
      description: "Adds branding without modifying original billing templates.",
    },
    {
      label: "Batch-Watermark Multiple Contracts",
      input: "5 contract PDFs in queue; Text: FOR REVIEW ONLY",
      output: "5 individually downloadable stamped PDFs processed locally",
      description: "Stamps an entire folder packet simultaneously in your browser.",
    },
  ],
  faq: [
    {
      question: "Are my PDFs or logo images uploaded to any server?",
      answer: "No. Watermark rendering runs completely inside browser Web Workers without remote file transfers.",
    },
    {
      question: "Does adding a watermark prevent someone with a PDF editor from deleting it?",
      answer: "A standard PDF text/image watermark is a visual deterrent—vector editors can select overlay objects unless pages are flattened or locked with permissions via Lock / Unlock PDF.",
    },
    {
      question: "Can I use PNG transparency for logo watermarks?",
      answer: "Yes. Transparent PNG and standard JPG images up to 5MB are supported alongside the Opacity slider.",
    },
    {
      question: "Can I watermark several PDFs at once?",
      answer: "Yes. Add multiple PDF files to the queue, configure your settings once, and click Watermark All.",
    },
    {
      question: "Does Watermark PDF work offline?",
      answer: "Yes. Once loaded, all stamping features function offline cleanly.",
    },
  ],
  useCases: [
    "Marking confidential HR or board packets with visible status labels.",
    "Stamping sample architectural or consulting decks with DEMO overlays.",
    "Batch-adding subtle branding marks across client handouts offline.",
  ],
  commonErrors: [
    {
      error: "Image Exceeds 5MB Limit",
      fix: "Compress or resize large watermark PNG/JPG logos under 5MB before attaching them.",
    },
  ],
  alternatives: ["Lock / Unlock PDF", "Remove PDF Metadata", "Merge PDF"],
};
