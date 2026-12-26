import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import BarcodeGeneratorClientWrapper from "./BarcodeGeneratorClientWrapper";

const toolId = "barcode-generator";
const cat = CATEGORIES.find((c) => c.id === "utilities");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function BarcodeGeneratorPage() {
  return (
    <ToolShell
      title="1D Barcode Generator"
      description="Generate scannable EAN-13, UPC-A, and Code 128B 1D barcodes locally as crisp SVG or PNG. Computes GS1 check digits and mod-103 checksums with zero uploads."
      category={cat}
      toolId={toolId}
      content={{
        detailedDescription: `This **1D Barcode Generator** encodes **EAN-13**, **UPC-A**, and **Code 128B** symbols directly in your browser using a pure, zero-dependency module encoder and XML-safe SVG renderer. Contiguous dark bars are merged into single \`<rect>\` elements with \`shape-rendering="crispEdges"\` so barcodes remain razor sharp at any print or display size.

For retail formats, the encoder implements **GS1 modulo-10 check-digit computation and verification**: supply 12 digits for EAN-13 (or 11 for UPC-A) to append the check digit automatically, or enter the full 13/12 digits to validate an existing SKU before printing labels. For warehouse, asset-tag, and shipping workflows, **Code 128B** encodes any printable ASCII string (codes 32–126) with Start Code B (104), a weighted modulo-103 checksum, and Stop symbol (106).

Every generated preview is displayed through a sandboxed object URL (\`blob:\`) rather than injecting raw SVG markup into the DOM, and all exports (vector **SVG** or 2× raster **PNG**) happen locally with zero server uploads.`,
        howTo: [
          "Choose a symbology tab: **EAN-13** (international retail), **UPC-A** (North American retail), or **Code 128B** (alphanumeric ASCII labels).",
          "Type your digits or SKU text. EAN-13 accepts 12 or 13 digits; UPC-A accepts 11 or 12 digits; Code 128B accepts printable ASCII (32–126).",
          "Adjust **Module Width**, **Bar Height**, **Quiet Zone**, **Label Size**, colors, and label visibility for your target scanner or label printer.",
          "Inspect the computed GS1 check digit or modulo-103 checksum, then export as **Download SVG**, **Download PNG (2x)**, or **Copy SVG**.",
        ],
        useCases: [
          "Generating printable retail product mockups and packaging proofs with validated EAN-13 or UPC-A codes.",
          "Creating internal warehouse bin, asset-tag, and serial-number labels using Code 128B.",
          "Checking whether an existing 13-digit EAN-13 or 12-digit UPC-A number has a valid GS1 check digit.",
          "Exporting crisp, high-contrast vector SVG barcodes for PDFs, invoices, and thermal label templates.",
        ],
        examples: [
          {
            label: "EAN-13 (12 digits → auto check digit)",
            input: "400638133393",
            output: "4006381333931 (95 modules, check digit 1)",
          },
          {
            label: "UPC-A (11 digits → auto check digit)",
            input: "03600029145",
            output: "036000291452 (95 modules, check digit 2)",
          },
          {
            label: "Code 128B ASCII label",
            input: "Code 128",
            output: "123 modules (Start B 104, mod-103 checksum 64, Stop 106)",
          },
        ],
        faq: [
          {
            question: "What is the difference between EAN-13 and UPC-A?",
            answer:
              "UPC-A encodes 12 digits primarily in North America. EAN-13 encodes 13 digits internationally and uses L/G parity across the left 6 digits based on the leading digit. Any UPC-A barcode produces the exact same 95-module bar pattern as its zero-prefixed EAN-13 equivalent.",
          },
          {
            question: "Why does the generator reject my 13-digit EAN-13 or 12-digit UPC-A code?",
            answer:
              "When you supply the final check digit, the encoder verifies it against the GS1 modulo-10 formula. A mismatch catches typos early before labels are printed.",
          },
          {
            question: "What is a quiet zone and why does it matter?",
            answer:
              "The quiet zone is the blank margin on each side of the bars. Laser and camera scanners rely on it to detect where the start and stop guard patterns begin. Keep at least 10 modules of high-contrast background for reliable scanning.",
          },
          {
            question: "Should I export SVG or PNG?",
            answer:
              "Use SVG for PDFs, design software, web pages, and laser/vector printing because it scales infinitely with crisp edges. Use 2× PNG when pasting into documents, slides, or apps that only accept raster images.",
          },
          {
            question: "Does this tool upload my SKU or product codes?",
            answer:
              "No. Encoding, SVG rendering, and PNG canvas export run strictly inside your browser with zero external requests.",
          },
        ],
      }}
    >
      <BarcodeGeneratorClientWrapper />

      <LearningHub title="Barcode Guard Patterns, Check Digits, and Quiet Zones">
        <LearningSection type="algorithm" title="GS1 Modulo-10 vs Code 128 Modulo-103">
          <p>
            EAN-13 sums its first 12 digits with alternating weights <code>1, 3, 1, 3…</code>{" "}
            whereas UPC-A weights its first 11 digits with <code>3, 1, 3, 1…</code>, taking{" "}
            <code>(10 - (sum % 10)) % 10</code>. Code 128B starts with symbol <code>104</code>, adds{" "}
            <code>symbol * position</code> (1-indexed), and appends the remainder modulo{" "}
            <code>103</code> before the 13-module Stop symbol (<code>106</code>).
          </p>
        </LearningSection>

        <LearningSection type="general" title="Why Color Contrast Matters">
          <p>
            Optical barcode scanners measure reflectance contrast using red or white light. Black
            bars on a pure white background give the highest margin; low-contrast colors or inverted
            (light-on-dark) bars frequently fail to scan on older handheld lasers.
          </p>
        </LearningSection>

        <QuizWidget
          questions={[
            {
              question: "How many total modules does a standard EAN-13 or UPC-A barcode contain?",
              options: ["64 modules", "83 modules", "95 modules", "128 modules"],
              correctIndex: 2,
              explanation:
                "Both EAN-13 and UPC-A contain 3 (start) + 42 (left 6 digits × 7) + 5 (center) + 42 (right 6 digits × 7) + 3 (end) = 95 modules.",
            },
          ]}
        />
      </LearningHub>
    </ToolShell>
  );
}
