import type { Metadata } from 'next';
import { ToolShell } from '@/components/ui/ToolShell';
import PdfCompareClientWrapper from '@/src/features/pdf-compare/pdf-compareClientWrapper';
import { generateToolMetadata } from '@/src/lib/seo';
import { CATEGORIES } from '@/src/tool-registry';
import { LearningHub, LearningSection } from '@/src/components/els/LearningHub';
import { QuizWidget } from '@/src/components/els/QuizWidget';

const toolId = "pdf-compare";
const cat = CATEGORIES.find(c => c.id === 'pdf');

export async function generateMetadata(): Promise<Metadata> {
  return generateToolMetadata(toolId);
}

export default function Page() {
  return (
    <ToolShell 
      toolId={toolId} 
      title="Compare PDFs"
      description="Extract and compare text differences between two PDF documents locally."
      category={cat}
    >
      <PdfCompareClientWrapper />

      <LearningHub title="Understanding PDF Text Diffing">
        
        <LearningSection type="architecture" title="Text Extraction Before Diffing">
          <p>Unlike plain source-code files, PDFs store glyphs and positioned text runs inside page content streams rather than simple newline-delimited strings.</p>
          <p className="mt-2">Before comparing two documents, the tool extracts the readable text content from each page of both PDFs in order, normalizing it into comparable line sequences.</p>
        </LearningSection>
        
        <LearningSection type="algorithm" title="Line and Character-Level Diffing">
          <p>Once text is extracted from both documents, a line-level diff algorithm identifies added, removed, and unchanged lines across the Original and Modified files.</p>
          <p className="mt-2">Paired modifications also run a bounded character-level diff so small edits—like a changed number, date, or clause word—stand out inside Split or Unified view, with an option to ignore whitespace changes.</p>
        </LearningSection>

        <LearningSection type="performance" title="Web Worker Execution">
          <p>Parsing PDF streams and computing diffs across long documents can take significant CPU time.</p>
          <p className="mt-2">By offloading PDF text extraction and line diff computation to background Web Workers with abort support, the main UI thread stays responsive and your files never leave your browser.</p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget 
            questions={[
              {
                question: "What happens if you compare two scanned PDFs that contain only flat images and no OCR text layer?",
                options: [
                  "The tool performs automatic cloud OCR.",
                  "No text differences will be detected because there is no embedded text stream to extract.",
                  "The browser crashes immediately.",
                  "It converts both PDFs into Word files first."
                ],
                correctIndex: 1,
                explanation: "This tool compares extracted text streams. Image-only scans require an embedded OCR text layer before text diffing can detect changes."
              },
              {
                question: "How does the tool keep the browser responsive while extracting text and computing diffs?",
                options: [
                  "It uploads the files to a server.",
                  "It only compares the first paragraph.",
                  "It offloads PDF text extraction and diff computation to background Web Workers.",
                  "It disables scrolling during comparison."
                ],
                correctIndex: 2,
                explanation: "Web Workers allow browsers to run heavy PDF parsing and diff tasks in the background without blocking the UI thread."
              }
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
