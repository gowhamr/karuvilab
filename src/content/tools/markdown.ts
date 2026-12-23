import { ToolContent } from '../../registry/types';

export const markdown: ToolContent = {
  detailedDescription: `
<p>The KaruviLab <strong>Markdown Editor</strong> is a browser-native authoring studio for technical documentation, README files, diagrams, and formatted notes. Edit source Markdown directly in Monaco, switch to visual rich-text mode, or preview sanitized GitHub Flavored Markdown (GFM) with syntax-highlighted code fences, tables, task lists, and inline <strong>Mermaid</strong> diagrams side by side.</p>

<p>Because rendering, linting, client-side spell checking, and diagram generation run inside your browser without cloud syncing, sensitive specifications and internal design docs remain strictly on your device. Every preview pass sanitizes output through KaruviLab&apos;s XSS security pipeline before DOM insertion.</p>

<p>Export finished documents cleanly as HTML, Markdown, PNG diagrams, print-ready PDF layouts, or portable Word (DOCX) packages directly in browser memory—even offline.</p>
`,
  howTo: [
    "Type Markdown syntax or switch to Visual Editor mode using the top mode selector.",
    "Use the split or preview toggle to inspect rendered headings, GFM tables, fenced code blocks, and Mermaid diagrams live.",
    "Insert structured flowcharts or sequence diagrams quickly from the built-in Mermaid Diagram Gallery.",
    "Toggle built-in spell checking or extract a live Table of Contents from your document headings.",
    "Copy clean HTML/Markdown or export your document locally as HTML, Markdown, PNG, or DOCX."
  ],
  faq: [
    {
      question: "What Markdown standard and extensions are supported?",
      answer: "The editor supports CommonMark plus GitHub Flavored Markdown extensions including tables, checklists, strikethrough, fenced code highlighting, and Mermaid diagram blocks."
    },
    {
      question: "Are my documents uploaded to a server for preview or export?",
      answer: "No. Parsing, XSS sanitization, diagram rendering, and HTML or DOCX file creation all execute locally in your browser."
    },
    {
      question: "Can I preview and export Mermaid flowcharts?",
      answer: "Yes. Write ```mermaid blocks directly or insert templates from the Diagram Gallery, then inspect or export rendered vector graphics as PNG."
    },
    {
      question: "Does the editor support client-side spell checking?",
      answer: "Yes. An optional worker-based spell checker underlines misspelled words directly inside the editor while keeping text private."
    },
    {
      question: "How is preview HTML protected against unsafe scripts?",
      answer: "Every rendered HTML fragment passes through DOMPurify sanitization before rendering or exporting."
    }
  ],
  useCases: [
    "Writing and verifying GitHub README files, changelogs, and technical RFCs with diagrams.",
    "Drafting API architecture notes offline with Mermaid sequence and flowchart blocks.",
    "Converting Markdown specifications into clean HTML or DOCX files locally.",
    "Proofreading long-form technical tutorials with distraction-free Focus Mode and Table of Contents navigation."
  ],
  examples: [
    {
      label: "Heading and Inline Formatting",
      input: "## Project Overview\n**This tool** compiles *clean* GFM HTML.",
      output: "Rendered <h2> and emphasized paragraph with live Table of Contents entry.",
      description: "Demonstrates real-time CommonMark and inline emphasis rendering."
    },
    {
      label: "GFM Task List & Table",
      input: "| Check | Status |\n|---|---|\n| Offline | Done |",
      output: "Formatted semantic HTML table in preview and exported HTML.",
      description: "Renders structured GitHub Flavored Markdown tables cleanly."
    },
    {
      label: "Mermaid Sequence Diagram",
      input: "```mermaid\ngraph TD; Client-->Worker;\n```",
      output: "Interactive zoomed diagram preview with PNG download option.",
      description: "Compiles diagram syntax client-side into SVG right inside the preview pane."
    }
  ],
  commonErrors: [
    {
      error: "Tables fail to align as columns",
      fix: "Confirm each row uses pipe | delimiters and includes a valid header separator row such as | --- | --- |."
    },
    {
      error: "Mermaid diagram displays a syntax error",
      fix: "Verify arrow tokens and quoted node labels inside ```mermaid fenced blocks, or start from a template in the Diagram Gallery."
    }
  ],
  alternatives: ["Notes", "Grammar & Spell Checker", "HTML Viewer"]
};
