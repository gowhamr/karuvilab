import { ToolContent } from '../../registry/types';

export const gratuityCalculator: ToolContent = {
  detailedDescription: `
<p>The KaruviLab <strong>Gratuity Calculator</strong> computes statutory end-of-service gratuity benefits in India locally in your browser without sending salary details over the network.</p>

<p>Under the Payment of Gratuity Act, 1972, gratuity rewards long-serving employees who complete at least five years of continuous service (or 4 years and 240 days in many judicial interpretations). The calculation depends on whether your employer is covered under the Act:</p>
<ul>
  <li><strong>Covered Employers (10+ employees):</strong> Uses a 26-working-day month formula: <code>(Basic + DA) × 15 × Years ÷ 26</code>. Partial service exceeding 6 months in the final year is rounded up to the next full year.</li>
  <li><strong>Non-Covered Employers:</strong> Uses a 30-day month formula: <code>(Basic + DA) × 15 × Completed Years ÷ 30</code>, counting only fully completed years.</li>
  <li><strong>Section 10(10) Tax Exemption:</strong> Displays both the tax-exempt gratuity amount (up to ₹20,00,000) and any taxable excess.</li>
</ul>

<p>All calculations run locally in browser memory, keeping your compensation and tenure details private.</p>
`,
  howTo: [
    "<strong>Enter Last Drawn Salary:</strong> Input your monthly Basic Salary plus Dearness Allowance (DA), excluding HRA and bonuses.",
    "<strong>Set Tenure:</strong> Enter completed years of service and any additional months (0 to 11).",
    "<strong>Select Coverage Status:</strong> Choose whether your employer is covered under the Payment of Gratuity Act, 1972.",
    "<strong>Review Payout & Tax Split:</strong> Inspect your total gratuity, effective rounded tenure, tax-exempt portion up to ₹20 Lakhs, and taxable balance."
  ],
  faq: [
    {
      question: "What salary components count toward gratuity?",
      answer: "Only your last drawn Basic Salary and Dearness Allowance (DA) are included. Allowances such as HRA, LTA, conveyance, and performance bonuses are excluded."
    },
    {
      question: "Why does the covered formula divide by 26 instead of 30?",
      answer: "The Payment of Gratuity Act, 1972 treats a working month as 26 days (excluding four weekly off days) and grants 15 days of wages for each year of service."
    },
    {
      question: "How are additional months rounded?",
      answer: "For employers covered under the Act, more than 6 months (7 months or more) in the final year rounds up to the next full year. Non-covered calculations count only full completed years."
    },
    {
      question: "How much gratuity is tax-exempt?",
      answer: "Under Section 10(10) of the Income Tax Act, gratuity up to ₹20,00,000 is exempt from income tax for eligible private-sector employees, with any excess taxed at your slab rate."
    },
    {
      question: "Is my salary data uploaded to a server?",
      answer: "No. All calculations happen locally in your browser. Your compensation and tenure details never leave your device."
    }
  ]
};
