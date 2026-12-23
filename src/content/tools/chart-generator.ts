import { ToolContent } from '../../registry/types';

export const chartGeneratorContent: ToolContent = {
  detailedDescription: `
<p>The KaruviLab <strong>Chart &amp; Graph Generator</strong> transforms structured metrics or CSV rows into sharp SVG visualizations—supporting <strong>Bar</strong>, <strong>Line</strong>, <strong>Area</strong>, <strong>Pie</strong>, and <strong>Doughnut</strong> charts cleanly inside your browser.</p>

<p>Everything runs locally inside browser memory without uploading spreadsheets or financial figures to cloud charting tools. Customize palettes, toggle gridlines or smooth Bezier curves, copy inline SVG code directly, or export standalone high-resolution 1600×1200 PNG charts offline.</p>
`,
  howTo: [
    "Select Bar, Line, Area, Pie, or Doughnut under Chart Configuration and enter an optional Chart Title.",
    "Add, reorder, recolor, or adjust labels and values in Data Points—or click Import CSV to paste comma-separated rows.",
    "Customize Show Values, Show Grid, Smooth Curves, and Color Palette options to match your report styling.",
    "Click Export PNG (or Copy SVG / Copy Image) cleanly from the preview action bar.",
  ],
  examples: [
    {
      label: "Quarterly Revenue Bar Comparison",
      input: "Q1: 450, Q2: 680, Q3: 520, Q4: 890 (Chart Type: Bar)",
      output: "Labeled vertical bar SVG with gridlines and standalone white-background PNG export",
      description: "Visualizes seasonal growth clearly without sharing revenue externally.",
    },
    {
      label: "100% Single-Category Allocation Doughnut",
      input: "Infrastructure: 100 (Chart Type: Doughnut)",
      output: "Complete full-ring annulus displaying centered 100% share label cleanly",
      description: "Renders single-slice 100% totals cleanly without SVG arc dropouts.",
    },
    {
      label: "CSV Paste Import",
      input: "Chrome, 65\\nSafari, 19\\nFirefox, 10",
      output: "Instant multi-series Pie/Bar breakdown ready for export",
      description: "Skips malformed rows cleanly with count feedback.",
    },
  ],
  faq: [
    {
      question: "Are my spreadsheets or CSV rows sent to any external server?",
      answer: "No. SVG rendering and canvas PNG conversion execute completely inside your browser.",
    },
    {
      question: "Which chart types and exports are supported?",
      answer: "You can render Bar, Line, Area, Pie, and Doughnut charts and export crisp 1600×1200 PNGs or copy raw SVG markup directly.",
    },
    {
      question: "Do exported PNGs keep axis labels and percentage text visible?",
      answer: "Yes. SVG elements embed explicit fill attributes so standalone rasterization renders labels cleanly rather than losing external CSS styles.",
    },
    {
      question: "Does it handle 100% single-slice pie or doughnut datasets?",
      answer: "Yes. Full-circle single slices draw complete circular rings properly instead of breaking arc geometry.",
    },
    {
      question: "Can I use Chart Generator offline?",
      answer: "Yes. Once loaded, chart editing and PNG/SVG export work completely offline.",
    },
  ],
  useCases: [
    "Creating quick stakeholder slides from confidential quarterly figures offline.",
    "Exporting lightweight SVG diagrams for engineering blog posts and docs.",
    "Comparing CSV poll distributions immediately inside a browser.",
  ],
  commonErrors: [
    {
      error: "CSV Import Skips Rows",
      fix: "Format each row cleanly as Label, NumericValue (non-negative numbers only) on separate lines.",
    },
  ],
  alternatives: ["CSV to JSON", "JSON to CSV", "Word Counter"],
};
