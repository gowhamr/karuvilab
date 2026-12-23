import { ToolContent } from '../../registry/types';

export const editMetadata: ToolContent = {
  detailedDescription: `
# KaruviLab Elite Learning Hub: PDF Metadata & Document Information Dictionary

Every PDF carries an internal **Document Information Dictionary** (the \`/Info\` dictionary) alongside optional XMP metadata streams. These hidden fields identify the document to operating systems, search engines, and PDF readers without changing any visible text on the pages.

---

## 1. Standard PDF Metadata Fields

This tool reads and updates the six core Document Information Dictionary fields supported by the PDF specification (ISO 32000-1):

- **Title (\`/Title\`):** The human-readable document title shown in browser tabs and PDF viewer title bars.
- **Author (\`/Author\`):** The person or organization credited with writing the document.
- **Subject (\`/Subject\`):** A short summary of the document's topic.
- **Keywords (\`/Keywords\`):** Comma-separated search terms indexed by desktop search and document management systems.
- **Creator (\`/Creator\`):** The originating application that created the source document (for example, LibreOffice Writer or LaTeX).
- **Producer (\`/Producer\`):** The software library that converted or serialized the file into PDF format.

---

## 2. Privacy & Forensics Considerations

| Risk | Explanation |
|------|-------------|
| **Unintended Author Leakage** | Exporting a PDF from an office suite often embeds your OS username, full name, or internal template name in \`/Author\` and \`/Creator\`. |
| **Stale File Titles** | Renaming \`draft-v3.pdf\` to \`final-proposal.pdf\` does not change the internal \`/Title\`, so viewers may still display the old draft title in the window bar. |
| **Local Browser Editing** | KaruviLab reads and rewrites the PDF dictionary inside a browser Web Worker—your confidential files are never uploaded to external servers. |

---

## 3. Standards & References
- **ISO 32000-1 (Section 14.3.3):** Document Information Dictionary — Defines \`Title\`, \`Author\`, \`Subject\`, \`Keywords\`, \`Creator\`, and \`Producer\`.
`,
  howTo: [
    "**Step 1:** Drop or select a PDF document from your device.",
    "**Step 2:** Review the existing Title, Author, Subject, Keywords, Creator, and Producer properties parsed locally.",
    "**Step 3:** Edit or clear any fields as needed (enter Keywords as comma-separated terms).",
    "**Step 4:** Click 'Update Metadata' to rewrite the PDF dictionary in a Web Worker and download the updated file."
  ],
  faq: [
    {
      question: "Are my PDFs uploaded to analyze or edit metadata?",
      answer: "No. KaruviLab parses and updates the Document Information Dictionary locally inside your browser Web Worker with zero server uploads."
    },
    {
      question: "Does editing the Title change text on the cover page?",
      answer: "No. PDF metadata lives in the internal Document Information Dictionary rather than the visual page content stream, so page layouts remain untouched."
    },
    {
      question: "How should I format multiple Keywords?",
      answer: "Separate keywords with commas (for example: finance, quarterly report, 2026). The tool splits and trims them into the PDF keywords list."
    },
    {
      question: "Why does my browser tab show the wrong title for a PDF?",
      answer: "Browsers and PDF readers display the internal /Title metadata field rather than the filename. Updating Title fixes what viewers display."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes. Once loaded, reading and updating PDF metadata runs completely offline in your browser."
    }
  ],
  useCases: [
    "Updating the internal PDF Title so browser tabs and search results display the right name",
    "Replacing personal or contractor usernames in Author and Creator fields before publishing",
    "Adding structured Subject and Keywords metadata for internal document archives"
  ],
  examples: [
    { label: "Fix Browser Tab Title", input: "Title: 'Microsoft Word - Draft1.docx'", output: "Title: 'Q4 Engineering Architecture Brief'", description: "Sets a clean document title without re-exporting from the source editor." },
    { label: "Anonymize Creator Metadata", input: "Author: 'jdoe_laptop', Creator: 'Word 2019'", output: "Author: 'KaruviLab Publishing', Creator: ''", description: "Removes personal workstation names before public distribution." },
    { label: "Add Search Keywords", input: "Keywords: (empty)", output: "Keywords: 'invoice, tax, 2026, vendor'", description: "Improves desktop and archive searchability with comma-separated keywords." }
  ],
  commonErrors: [],
  alternatives: ["Remove Metadata", "Compress PDF"]
};
