import { ToolContent } from '../../registry/types';

export const invoiceGenerator: ToolContent = {
  detailedDescription: "Create professional, branded invoices directly in your browser with KaruviLab's Invoice Generator. Choose from Classic, Modern, Professional, or Minimal layouts, upload your logo, add itemized quantities and prices, apply percentage discounts and GST/tax rates, and export print-ready PDF invoices or use browser print formatting. Every calculation, auto-saved local draft, and PDF generation pass runs client-side with zero server uploads.",
  howTo: [
    "Choose one of four visual styles (Classic, Modern, Professional, or Minimal), set your currency symbol, and optionally upload a PNG or JPG logo.",
    "Enter your business sender details (From) and your client's billing information (Bill To).",
    "Add line items for products or services with description, quantity, and unit price.",
    "Configure percentage discount, GST/tax rate, invoice dates, payment status, notes, and terms, then print or click Download PDF."
  ],
  faq: [
    {
      question: "Is my business data secure?",
      answer: "Yes. All calculations, local draft auto-saves, and PDF generation happen inside your browser. No business data, client details, or logos are uploaded to a server."
    },
    {
      question: "Can I add my company logo?",
      answer: "Yes. You can upload a PNG or JPG logo, which is embedded directly into the generated PDF locally."
    },
    {
      question: "What invoice templates are available?",
      answer: "Four visual styles are supported: Classic, Modern, Professional, and Minimal."
    },
    {
      question: "Can I customize currency, tax, and discounts?",
      answer: "Yes. You can type a custom currency symbol, apply an overall percentage discount before tax, and set any GST or tax rate percentage."
    },
    {
      question: "Are my invoice drafts saved between sessions?",
      answer: "Draft fields are saved locally in your browser via auto-save (oversized logos over 500 KB are excluded from draft persistence) and never leave your device."
    }
  ],
  useCases: [
    "Freelancers creating professional billing for domestic and international clients",
    "Small business owners generating quick, itemized invoices with tax and discounts",
    "Agencies looking for a private, no-signup invoice creation workspace",
    "Consultants needing printable and PDF-downloadable invoices without sharing client records"
  ],
  examples: [
    {
      label: "Modern Service Invoice",
      input: "Logo + Consulting Line Item + 18% GST",
      output: "Modern layout PDF with header banner, party columns, and itemized tax breakdown."
    },
    {
      label: "Discounted Retainer Billing",
      input: "2 Line Items + 10% Discount + 18% GST",
      output: "Discount applied to subtotal before tax, reflected in both preview summary and PDF."
    },
    {
      label: "Minimalist Paid Receipt",
      input: "Minimal template + Status: Paid + Due Date",
      output: "Clean header layout marked as PAID for completed client billing."
    }
  ]
};
