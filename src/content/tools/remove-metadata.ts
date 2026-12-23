import { ToolContent } from '../../registry/types';

export const removeMetadata: ToolContent = {
  detailedDescription: `
<p>The <strong>Remove PDF Metadata</strong> tool inspects and strips document metadata properties from PDF files directly in your browser. Sensitive drafts often embed hidden authoring clues—your name, employer username, Adobe or Word software version, creation timestamps, and <strong>XMP (Extensible Metadata Platform)</strong> XML streams—inside the file header.</p>

<p>Instead of uploading confidential PDFs to third-party servers, KaruviLab executes metadata removal inside a background Web Worker using <code>pdf-lib</code>. When scrubbing is triggered, the worker clears both the standard PDF <code>/Info</code> dictionary keys (<code>Title</code>, <code>Author</code>, <code>Subject</code>, <code>Keywords</code>, <code>Producer</code>, <code>Creator</code>, <code>CreationDate</code>, <code>ModDate</code>) and removes the catalog <code>/Metadata</code> XMP stream pointer, without re-adding a fresh modification timestamp.</p>

<h3>What Metadata Removal Covers</h3>
<ul>
  <li><strong>Info Dictionary Keys:</strong> Removes visible property strings and creation/modification date entries.</li>
  <li><strong>XMP Stream Pointer:</strong> Deletes the catalog <code>/Metadata</code> reference so bloated XML edit histories are detached cleanly.</li>
  <li><strong>Visual Content Preserved:</strong> Vector text, fonts, and page layouts remain crisp without rasterization.</li>
</ul>
`,
  howTo: [
    "Upload a PDF file to load its existing Info dictionary fields (Title, Author, Subject, Keywords, Producer, Creator).",
    "Review the displayed metadata properties found inside the PDF header.",
    "Click Remove All Metadata to clear the Info keys, dates, and catalog XMP metadata stream in a background worker.",
    "Download your cleaned PDF file immediately without touching any external server.",
  ],
  examples: [
    {
      label: "Anonymize Peer Review Drafts",
      input: "ResearchPaper.pdf containing Author: J. Doe and Creator: Microsoft Word 365",
      output: "Cleaned PDF with Title, Author, Producer, Creator, timestamps, and XMP detached",
      description: "Prevents double-blind reviewers from reading author usernames from document properties.",
    },
    {
      label: "Strip Hidden XMP When Standard Fields Look Blank",
      input: "Exported PDF showing blank Title/Author in Acrobat Info but containing XML history",
      output: "Exported PDF with /Metadata catalog pointer removed",
      description: "Clears hidden XML payloads even when standard Info strings appear empty.",
    },
    {
      label: "Pre-Publication Compliance Check",
      input: "Press release PDF created internally by staging CMS",
      output: "Clean public PDF ready for distribution without internal producer banners",
      description: "Removes internal toolchain strings before external publication.",
    },
  ],
  faq: [
    {
      question: "Are my PDF files uploaded anywhere during metadata removal?",
      answer: "No. File parsing and metadata scrubbing run 100% locally inside a browser Web Worker.",
    },
    {
      question: "Does Remove PDF Metadata modify visible page text or watermarks?",
      answer: "No. It strips header Info fields, timestamps, and XMP metadata pointers while preserving rendered page content.",
    },
    {
      question: "Does this tool work on JPEG/PNG photos or PDFs?",
      answer: "This tool is built specifically for PDF documents. Use image metadata utilities for JPEG EXIF cleaning.",
    },
    {
      question: "Why does the exported PDF omit a new Modification Date?",
      answer: "In removal mode, the worker avoids stamping a fresh ModDate and deletes existing CreationDate and ModDate keys for cleaner anonymization.",
    },
    {
      question: "Can I edit metadata values instead of erasing everything?",
      answer: "Yes. Open Edit Metadata to inspect and overwrite Title, Author, Subject, or Keywords manually.",
    },
  ],
  useCases: [
    "Preparing anonymous manuscripts for blind peer review or legal disclosures.",
    "Removing internal software producer names and edit timestamps before public release.",
    "Auditing PDF document headers offline before uploading to external repositories.",
  ],
  commonErrors: [
    {
      error: "Encrypted PDF Cannot Be Modified",
      fix: "Decrypt password-protected PDFs using Lock / Unlock PDF before stripping metadata.",
    },
  ],
  alternatives: ["Edit Metadata", "Lock / Unlock PDF", "Watermark PDF"],
};
