import { ToolContent } from '../../registry/types';

export const tdsCalculator: ToolContent = {
  detailedDescription: `
<p>The KaruviLab TDS (Tax Deducted at Source) Calculator helps businesses, accountants, freelancers, and finance teams estimate Indian Income Tax TDS deductions across major resident payment sections including <code>194A</code> (Interest), <code>194C</code> (Contractors), <code>194H</code> (Commission &amp; Brokerage), <code>194I</code> (Rent), <code>194J</code> (Professional &amp; Technical Fees), and <code>194Q</code> (Purchase of Goods). Operating 100% locally in your browser with zero uploads or tracking telemetry, it computes exemption thresholds, Individual/HUF vs Company/Firm rates, Section 206AA non-PAN overrides, and exact net payable invoice amounts.</p>

<p>Computing statutory TDS manually requires checking both whether a payment breaches section-specific thresholds and how that section applies the rate:</p>
<ul>
  <li><strong>Section-Specific Threshold &amp; Marginal Excess (Sec 194Q):</strong> Below the statutory threshold limit, TDS stays zero; under Section 194Q (Purchase of Goods above ₹50,00,000), the 0.1% deduction applies strictly to the excess amount over ₹50,00,000 rather than the full invoice total.</li>
  <li><strong>Entity &amp; PAN Differentiation:</strong> Switches automatically between Individual/HUF (1%) and Company/Firm (2%) rates under Section 194C and enforces the statutory 20% minimum floor under Section 206AA when a valid PAN is unavailable.</li>
  <li><strong>Zero-Upload Privacy:</strong> Vendor invoices, contractor payouts, and commission totals never leave local browser memory.</li>
</ul>
`,
  howTo: [
    "Choose the Nature of Payment (Section) from the dropdown list (such as Sec 194J Professional Fees or Sec 194C Contractor).",
    "Enter the gross Payment Amount in rupees (₹).",
    "Select the Payee Type (Individual / HUF vs Company / Firm) to apply section-specific rate tiers.",
    "Check or uncheck Valid PAN Provided (Sec 206AA) and review TDS Rate Applied, TDS Amount to Deduct, and Net Payable to Payee.",
  ],
  faq: [
    {
      question: "How is Section 194Q (Purchase of Goods) TDS calculated differently from other sections?",
      answer: "For most sections (like 194J or 194C), crossing the threshold triggers TDS on the full payment. Under Section 194Q, 0.1% TDS applies only on the amount exceeding ₹50,00,000 in a financial year.",
    },
    {
      question: "What happens if the vendor or payee has not furnished a valid PAN?",
      answer: "Under Section 206AA of the Income Tax Act, failing to provide a valid PAN attracts a minimum TDS rate of 20% (or the normal statutory rate, whichever is higher).",
    },
    {
      question: "Why do Individual/HUF and Company/Firm payees have different rates in Section 194C?",
      answer: "Contractual payments to Individuals or HUFs attract a 1% TDS rate once thresholds are crossed, whereas payments to Companies, Firms, or LLPs attract 2%.",
    },
    {
      question: "Does this calculator add Health & Education Cess on resident vendor TDS?",
      answer: "No. Standard resident non-salary TDS deductions under Sections 194A through 194Q do not carry additional Health & Education Cess (which applies to salary u/s 192 or non-resident payouts u/s 195).",
    },
    {
      question: "Are my invoice values and vendor payout checks sent anywhere?",
      answer: "No. Every calculation executes offline in your browser with zero server storage or tracking.",
    },
  ],
  useCases: [
    "Verifying net vendor invoice payouts before releasing NEFT/RTGS remittances.",
    "Checking freelance retainer TDS under Section 194J(a) vs technical consultancy under 194J(b).",
    "Estimating excess-only 0.1% Section 194Q deductions on large inventory purchases above ₹50 Lakh.",
    "Explaining the 20% Section 206AA withholding penalty to unverified suppliers.",
  ],
  examples: [
    {
      label: "Professional Fees Below vs Above Sec 194J Threshold",
      input: "Section: 194J_A | Amount: ₹50,000 | Payee: Individual | Valid PAN: Yes",
      output: "TDS Rate: 10% | TDS Amount: ₹5,000 | Net Payable: ₹45,000",
      description: "Exceeds ₹30,000 threshold, triggering 10% withholding on the full invoice.",
    },
    {
      label: "Purchase of Goods u/s 194Q (Excess Only)",
      input: "Section: 194Q | Amount: ₹60,00,000 | Valid PAN: Yes",
      output: "Rate: 0.1% | Taxable Excess: ₹10,00,000 | TDS: ₹1,000 | Net Payable: ₹59,99,000",
      description: "Deducts 0.1% solely on the ₹10,00,000 portion above ₹50,00,000.",
    },
    {
      label: "Missing PAN Enforcement (Sec 206AA)",
      input: "Section: 194C (Individual) | Amount: ₹50,000 | Valid PAN: No",
      output: "TDS Rate: 20% (Sec 206AA floor) | TDS: ₹10,000 | Net Payable: ₹40,000",
      description: "Overrides standard 1% rate with mandatory 20% without PAN.",
    },
  ],
  commonErrors: [
    {
      error: "Applying 0.1% Section 194Q to the Entire ₹50L+ Invoice Total",
      fix: "Remember Sec 194Q applies only to amounts exceeding ₹50,00,000—this calculator deducts only on the excess.",
    },
    {
      error: "Ignoring Aggregate Annual Contractor Payments Over ₹1,00,000",
      fix: "If single contractor bills sit under ₹30,000 each but annual totals surpass ₹1,00,000, choose Sec 194C (Aggregate).",
    },
  ],
  alternatives: ["Indian Salary Calculator", "GST Calculator", "Percentage Calculator"],
};
