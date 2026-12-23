import { ToolContent } from '../../registry/types';

export const qrcode: ToolContent = {
  detailedDescription: `
<p>The KaruviLab <strong>QR Code Generator</strong> creates crisp QR codes directly inside your browser for arbitrary text or URLs, UPI payment links, Wi-Fi network credentials, and vCard contact badges. Because generation uses client-side canvas encoding, sensitive inputs like Wi-Fi passphrases or private contact details never leave your device.</p>

<p>Choose your template tab—Text / URL, UPI Payment, Wi-Fi, or vCard—fill in the fields, and adjust both resolution size and Reed-Solomon Error Correction Level (L, M, Q, or H). The QR preview refreshes live via a browser Blob URL and exports as a high-contrast PNG image ready for screens, documents, or printouts.</p>

<p>Once loaded, the entire generator operates offline with zero telemetry and zero server uploads, making it suitable for event organizers, restaurants, field teams, and personal credential sharing.</p>
`,
  howTo: [
    "Select a template tab: Text / URL, UPI Payment, Wi-Fi, or vCard.",
    "Enter the destination link, UPI ID, Wi-Fi SSID/password, or contact details in the form fields.",
    "Adjust Error Correction Level (L, M, Q, or H) and output PNG pixel size in the options panel.",
    "Confirm the live QR preview renders without validation errors on the right.",
    "Click Download PNG to save the generated QR code locally to your device."
  ],
  faq: [
    {
      question: "What does the Error Correction Level (L, M, Q, H) control?",
      answer: "Reed-Solomon error correction adds parity data so scanners can still read damaged or partially obscured codes. Level L recovers roughly 7%, M recovers 15%, Q recovers 25%, and H recovers 30%."
    },
    {
      question: "Are Wi-Fi passwords or vCard details uploaded to a server?",
      answer: "No. QR matrices and PNG images are rendered purely inside your browser memory using client-side JavaScript."
    },
    {
      question: "What payment format does the UPI Payment tab produce?",
      answer: "It formats a standard upi://pay intent string from your VPA (UPI ID), optional payee name, amount, and transaction note so Indian UPI apps can scan it directly."
    },
    {
      question: "Does this generator work offline?",
      answer: "Yes. After loading the page, encoding, previewing, and downloading PNG QR codes work without an active internet connection."
    },
    {
      question: "How much data should I put into one QR code?",
      answer: "Although high-capacity QR versions can encode thousands of characters, shorter strings produce simpler dot patterns that scan faster at smaller physical sizes."
    }
  ],
  useCases: [
    "Creating scannable guest Wi-Fi codes for cafes, offices, and home networks.",
    "Generating quick UPI payment QR codes for invoices or merchant counters.",
    "Encoding vCard digital business cards for conferences and resumes.",
    "Turning URLs or coupon strings into downloadable PNG assets offline."
  ],
  examples: [
    {
      label: "Website URL QR",
      input: "https://karuvilab.com",
      output: "High-contrast scannable PNG encoding the full HTTPS destination.",
      description: "Shares a clickable link for signage, slides, or brochures."
    },
    {
      label: "Wi-Fi Network QR",
      input: "SSID: GuestNet, Encryption: WPA",
      output: "WIFI:T:WPA;S:GuestNet;P:...;; encoded locally as PNG.",
      description: "Lets smartphones join a Wi-Fi network in one camera scan."
    },
    {
      label: "vCard Contact Badge",
      input: "First Name: Jane, Email: jane@example.com",
      output: "BEGIN:VCARD... payload encoded offline for address-book import.",
      description: "Adds contact details directly on mobile cameras without typing."
    }
  ],
  commonErrors: [
    {
      error: "The QR code is too dense or hard to scan",
      fix: "Increase the size option or reduce extra text length so individual modules remain large enough for phone cameras."
    },
    {
      error: "Link opens as plain text instead of a browser URL",
      fix: "Make sure URLs include the full https:// or http:// scheme prefix."
    }
  ],
  alternatives: ["Barcode & QR Scanner", "Wi-Fi QR Code Generator"]
};
