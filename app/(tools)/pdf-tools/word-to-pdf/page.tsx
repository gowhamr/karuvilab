import { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import WordToPdfClientWrapper from "./WordToPdfClientWrapper";

const toolId = "word-to-pdf";

export const metadata: Metadata = generateToolMetadata(toolId);

export default function WordToPdfPage() {
  const cat = CATEGORIES.find(c => c.id === "pdf")!;
  return (
    <ToolShell
      title="Word to PDF"
      description="Convert Microsoft Word documents (.docx) to high-quality PDF files instantly. 100% private, browser-based conversion."
      category={cat}
      toolId={toolId}
    >
      <WordToPdfClientWrapper />

      <LearningHub title="Understanding Document Layout Conversion">
        
        <LearningSection type="architecture" title="Fluid vs Fixed Layouts">
          <p>A <code>.docx</code> file is actually a ZIP archive containing XML files (following the Office Open XML standard). These XML files describe fluid text paragraphs, margins, and inline images, but they do <strong>not</strong> define exact pixel coordinates on a page.</p>
          <p className="mt-2">A PDF, however, is a rigid coordinate system. To convert Word to PDF, our engine has to act like a mini web browser: it parses the XML, calculates the line-wrapping of paragraphs based on page margins, and translates those fluid paragraphs into exact <code>(X, Y)</code> coordinate plotting instructions required by the PDF format.</p>
        </LearningSection>
        
        <LearningSection type="security" title="Zero Upload Privacy">
          <p>Most Word-to-PDF converters upload your document to a cloud server (often running Microsoft Office or LibreOffice) to generate the PDF. This exposes your private documents to third parties.</p>
          <p className="mt-2">Our tool parses the OOXML data and renders the layout <strong>entirely inside your browser</strong> using WebAssembly. Your Word document is never uploaded to any server, guaranteeing total privacy.</p>
        </LearningSection>

        <LearningSection type="api" title="Standard Typography &amp; Text Layout">
          <p>If a Word document relies on proprietary desktop fonts (such as Calibri), a browser-only converter cannot extract OS font binaries directly.</p>
          <p className="mt-2">To stay fast, lightweight, and 100% offline inside a Web Worker, this tool extracts paragraph text via OOXML parsing and lays out wrapped lines cleanly onto standard A4 pages using PDF&apos;s built-in <strong>Times Roman</strong> font metrics, filtering characters unsupported by standard WinAnsi encoding.</p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget 
            questions={[
              {
                question: "What is the primary difference between a Word document (.docx) and a PDF file?",
                options: [
                  "Word documents are encrypted, PDFs are not.",
                  "Word documents are fluid XML structures that re-flow text, while PDFs are rigid coordinate-based rendering instructions.",
                  "Word documents can hold images, PDFs only hold text.",
                  "PDFs are made by Microsoft, Word is made by Adobe."
                ],
                correctIndex: 1,
                explanation: "A .docx file just says 'here is a paragraph'. A PDF file says 'draw these specific letters at exact X/Y coordinates on page 2'."
              },
              {
                question: "How does this browser-only converter lay out .docx documents offline without uploading them?",
                options: [
                  "It parses .docx paragraph text inside a Web Worker and wraps lines cleanly onto A4 PDF pages using standard built-in Times Roman PDF fonts.",
                  "It streams the document to an external desktop office suite.",
                  "It uploads proprietary fonts from your Windows folder.",
                  "It rasterizes every word into a bitmap screenshot first."
                ],
                correctIndex: 0,
                explanation: "Extracting paragraph text locally and laying it out with standard PDF Times Roman typography keeps the bundle tiny and avoids uploading private documents."
              }
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
