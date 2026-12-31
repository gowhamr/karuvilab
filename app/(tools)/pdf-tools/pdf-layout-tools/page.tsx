import { Metadata } from 'next';
import { CATEGORIES } from '@/src/tool-registry';
import { ToolShell } from '@/components/ui/ToolShell';
import { generateToolMetadata } from '@/src/lib/seo';
import { LearningHub, LearningSection } from '@/src/components/els/LearningHub';
import { QuizWidget } from '@/src/components/els/QuizWidget';
import PdfLayoutToolsClientWrapper from './PdfLayoutToolsClientWrapper';

const toolId = 'pdf-layout-tools';
const cat = CATEGORIES.find((c) => c.id === 'pdf');

export const metadata: Metadata = generateToolMetadata(toolId);

const toolContent = {
  detailedDescription: `
**PDF Flatten, N-up & Interleave** brings three everyday PDF layout and prepress operations together in one browser-only utility. Every transformation runs inside a background Web Worker using \`pdf-lib\` and \`pdfjs-dist\` with zero file uploads to KaruviLab servers.

### 1. Flatten PDF (AcroForm vs. Raster)
- **Flatten Form Fields (AcroForm):** Bakes interactive AcroForm fields (text boxes, checkboxes, radio buttons, dropdowns) into static page graphics while keeping vector text, hyperlinks, outlines, and page geometry intact. If a document has no AcroForm dictionary, it is rewritten cleanly with PDF object streams enabled. *Limitation:* dynamic XFA forms are not flattened by \`pdf-lib\`, and password-protected PDFs must be unlocked before processing.
- **Raster Flatten (Full Page Images):** Renders each page onto an opaque white \`OffscreenCanvas\` at your chosen render scale (\`0.75×\`–\`3.0×\`, where \`1.0× = 72 pt/in\`), encodes it as JPEG (\`40%\`–\`95%\` quality), and places those images into a fresh PDF with document info fields and catalog entries (\`Metadata\`, \`Outlines\`, \`Names\`, \`OpenAction\`, \`AcroForm\`) removed. Use raster flatten only when you intentionally need flat image pages—selectable/searchable text, links, bookmarks, outlines, and form fields are permanently removed, and output file sizes may increase depending on scale and quality.

### 2. N-up Multi-Page Imposition
Arrange **2, 4, 6, 9, or 16** source pages onto each output sheet in **A4** (\`595.28 × 841.89 pt\`), **US Letter** (\`612 × 792 pt\`), or **US Legal** (\`612 × 1008 pt\`) in either **portrait** or **landscape** orientation. Source pages are embedded losslessly as vector PDF XObjects via \`embedPdf()\`, laid out in row-major order (left-to-right, top-to-bottom), and scaled proportionally to fit inside each cell without cropping. Configurable outer margins span \`0–72 pt\`, with automatic cell gutters calculated as \`min(12, margin / 2)\` pt and optional \`0.5 pt\` cell borders.

### 3. Interleave Two PDFs (Duplex Scan Merge)
Combine two PDFs by alternating pages (\`A1, B1, A2, B2, …\`). When scanning double-sided documents on a single-sided sheet-fed scanner, scan the front sides into **PDF A**, flip the stack over, scan the back sides into **PDF B**, and enable **Reverse PDF B page order** so pages merge in proper reading order (\`A1, B(last), A2, B(last-1), …\`). If one PDF has more pages than the other, any unmatched trailing pages are appended in order at the end—no pages are silently discarded.

### Privacy & Local Execution
All files (up to 100 MB per PDF input) are read and processed strictly in browser memory with transferable \`ArrayBuffer\`s and cancellable \`AbortSignal\` pipelines. No document bytes leave your device.
  `.trim(),
  howTo: [
    '**Flatten:** Choose the **Flatten** tab, drop a PDF, pick either **Flatten Form Fields (AcroForm)** (keeps vector text) or **Raster Flatten** (renders every page to flat JPEG images; adjust scale and quality as needed), then click **Flatten PDF** and download the `*-flattened.pdf` result.',
    '**N-up Grid:** Choose the **N-up Grid** tab, drop a PDF, pick **2, 4, 6, 9, or 16** pages per sheet, set sheet size (**A4**, **US Letter**, or **US Legal**), orientation, outer margin (`0–72 pt`), and optional cell borders while checking the live grid preview. Click **Create N-up PDF** to download `*-Nup.pdf`.',
    '**Interleave:** Choose the **Interleave** tab, drop **PDF A (Odd / Front)** and **PDF B (Even / Back)**. Toggle **Reverse PDF B page order** if your back pages were scanned last-to-first, optionally click **Swap A / B** if inputs were dropped in reverse, then click **Interleave PDFs** to download `interleaved.pdf`.',
  ],
  useCases: [
    'Locking completed tax, HR, or contract AcroForm PDFs so form values cannot be accidentally edited while keeping text searchable.',
    'Flattening multi-layer PDFs into pure JPEG image pages when a receiving portal rejects interactive forms, embedded actions, or bookmarks.',
    'Printing slide decks, lecture notes, or meeting handouts at 4-up or 6-up per A4/Letter sheet to save paper and ink.',
    'Reassembling single-sided duplex scans where odd pages were scanned in one batch and flipped even pages were scanned in reverse.',
    'Creating contact sheets or visual proof pages (9-up or 16-up) with subtle hairline cell borders for quick design or print reviews.',
    'Combining paired cover/front and back-page PDF packets without uploading sensitive scans to a third-party web server.',
  ],
  examples: [
    {
      label: 'Locking a Signed AcroForm Contract',
      input: 'vendor-agreement-filled.pdf (fillable AcroForm, 6 pages)',
      output: 'vendor-agreement-filled-flattened.pdf (static vector form fields, searchable text preserved)',
      description: 'AcroForm mode converts editable fields into static graphics without rasterizing typography.',
    },
    {
      label: 'Lecture Slide Handouts (4-up A4 Landscape)',
      input: 'week-04-slides.pdf (24 landscape slides)',
      output: 'week-04-slides-4up.pdf (6 A4 landscape sheets, 2 × 2 grid, 18 pt margin with borders)',
      description: 'Embeds vector slide pages losslessly in row-major order and scales each slide proportionally.',
    },
    {
      label: 'Single-Sided Duplex Scan Merge',
      input: 'fronts.pdf (pages 1, 3, 5) + backs-flipped.pdf (pages 6, 4, 2) with Reverse PDF B enabled',
      output: 'interleaved.pdf (pages 1, 2, 3, 4, 5, 6 in exact reading order)',
      description: 'Reversing PDF B matches a flipped paper stack fed through a simplex document feeder.',
    },
  ],
  faq: [
    {
      question: 'What is the difference between AcroForm flatten and Raster flatten?',
      answer:
        'AcroForm flatten only converts interactive form fields into static page graphics while leaving vector text, links, and bookmarks intact. Raster flatten renders every page into a flat JPEG image on a white background, permanently removing selectable text, links, outlines, names, open actions, metadata, and form fields.',
    },
    {
      question: 'Why did Raster flatten make my PDF larger?',
      answer:
        'Vector text and shapes take very few bytes in a PDF. Converting crisp text pages into high-scale JPEG bitmaps (such as 2.0× or 3.0× at 90%+ quality) replaces compact font drawing instructions with pixel data, which frequently increases file size. Lowering the scale or JPEG quality reduces size at the expense of sharpness.',
    },
    {
      question: 'Does AcroForm flatten handle dynamic XFA forms?',
      answer:
        'No. `pdf-lib` only flattens standard AcroForm fields. Dynamic XML Forms Architecture (XFA) PDFs require specialized viewers or raster printing to convert them before processing.',
    },
    {
      question: 'What happens if PDF A and PDF B have different page counts during interleaving?',
      answer:
        'Pages alternate pair-by-pair up to the shorter document length. Any extra unmatched pages from the longer PDF are appended in order at the end so no pages are lost.',
    },
    {
      question: 'Can I process password-protected PDFs with these tools?',
      answer:
        'No. Encrypted PDFs must be unlocked first before flattening, N-up imposition, or interleaving. This tool will display an error message if it encounters an encrypted file.',
    },
    {
      question: 'Are my PDFs uploaded anywhere?',
      answer:
        'No. All processing runs locally in your browser using a Web Worker with transferable ArrayBuffers. Nothing is uploaded to KaruviLab servers.',
    },
  ],
};

export default function Page() {
  return (
    <ToolShell
      title="PDF Flatten, N-up & Interleave"
      description="Flatten AcroForm fields or rasterize pages, arrange 2–16 pages per sheet (N-up), and interleave duplex PDF scans locally in your browser."
      category={cat}
      toolId={toolId}
      content={toolContent}
    >
      <PdfLayoutToolsClientWrapper />

      <LearningHub
        title="Understanding PDF Flattening, N-up Imposition & Interleaving"
        description="How PDF object structures, vector XObjects, and rasterization pipelines work inside your browser."
      >
        <LearningSection type="architecture" title="Vector Flattening vs. Rasterization">
          <p>
            A PDF form stores interactive inputs separately from normal page content in an{' '}
            <strong>AcroForm</strong> dictionary paired with widget annotations. AcroForm flattening
            draws each field&apos;s appearance stream directly onto its page and removes the editable
            field definitions, preserving crisp vector typography and searchable text.
          </p>
          <p>
            Raster flattening takes the opposite route: it interprets each page with{' '}
            <code>pdfjs-dist</code> onto an <code>OffscreenCanvas</code>, encodes the pixels as
            JPEG, and builds a brand-new PDF containing only flat page images.
          </p>
        </LearningSection>

        <LearningSection type="api" title="Lossless N-up via Form XObjects">
          <p>
            Rather than screenshotting source pages, the N-up tool calls{' '}
            <code>outDoc.embedPdf()</code> to embed each source page as a reusable vector Form
            XObject. Each slot computes a uniform scale factor (
            <code>min(cellW / w, cellH / h)</code>) to center the page without distortion or
            clipping.
          </p>
          <p>
            Outer margins span 0–72 PDF points (1 inch = 72 pt), and the interior gutter between
            adjacent cells scales automatically as <code>min(12, margin / 2)</code> pt.
          </p>
        </LearningSection>

        <LearningSection type="performance" title="Worker Memory & Transferables">
          <p>
            Every operation transfers your PDF&apos;s <code>ArrayBuffer</code> straight to a Web
            Worker so the main UI thread stays responsive at 60 fps and you can cancel long raster
            jobs mid-flight using an <code>AbortSignal</code>.
          </p>
          <p>
            Because transferring detaches the original buffer, this interface reads a fresh buffer
            from the selected <code>File</code> on each run so you can tweak scale, margins, or
            grid density without re-uploading.
          </p>
        </LearningSection>

        <LearningSection type="security" title="Honest Privacy & Metadata Limits">
          <p>
            Raster flattening clears document metadata fields and deletes catalog dictionaries such
            as <code>Metadata</code>, <code>Outlines</code>, <code>Names</code>,{' '}
            <code>OpenAction</code>, and <code>AcroForm</code>. However, flattening is not a
            certified redaction tool if you merely cover sensitive text in another editor—verify
            flattened outputs before sharing externally.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget
            question="When combining front and back PDFs captured on a single-sided scanner (where the stack was flipped to scan the back sides), which interleaving setting produces the correct reading order?"
            options={[
              {
                id: 'a',
                text: 'Leave PDF B in forward order and enable Swap A / B.',
                isCorrect: false,
                explanation:
                  'Swapping A and B puts the flipped back sides first without reversing their order, scrambling the entire document.',
              },
              {
                id: 'b',
                text: 'Put front pages in PDF A, back pages in PDF B, and enable Reverse PDF B page order.',
                isCorrect: true,
                explanation:
                  'Flipping a stack after scanning odd pages (1, 3, 5) feeds the even pages last-to-first (6, 4, 2). Reversing PDF B aligns A1-B(last), A2-B(last-1), producing 1, 2, 3, 4, 5, 6.',
              },
              {
                id: 'c',
                text: 'Run AcroForm Flatten on both files before interleaving.',
                isCorrect: false,
                explanation:
                  'Flattening form fields does not reorder pages. Reverse PDF B is what restores even-page ordering.',
              },
              {
                id: 'd',
                text: 'Use 2-up N-up mode to place odd and even pages on the same sheet.',
                isCorrect: false,
                explanation:
                  '2-up places two pages side-by-side on one sheet rather than interleaving separate front and back PDFs into sequential pages.',
              },
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
