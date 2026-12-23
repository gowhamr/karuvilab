import { ToolContent } from '../../registry/types';

export const hraCalculator: ToolContent = {
  detailedDescription: `
<p>The KaruviLab <strong>HRA Calculator</strong> computes your House Rent Allowance tax exemption under Section 10(13A) of the Indian Income Tax Act directly in your browser.</p>

<p>Under the Old Tax Regime, salaried individuals living in rented accommodation can claim an HRA exemption equal to the <strong>minimum</strong> of three statutory limits:</p>
<ul>
  <li><strong>Actual HRA Received:</strong> The House Rent Allowance component paid by your employer.</li>
  <li><strong>City Salary Limit:</strong> <code>50%</code> of (Basic + DA) for Metro cities (Delhi, Mumbai, Chennai, Kolkata) or <code>40%</code> for Non-Metro cities.</li>
  <li><strong>Rent Over 10% of Salary:</strong> Actual rent paid minus <code>10%</code> of (Basic + DA), floored at zero.</li>
</ul>

<p>Toggle between monthly and annual figures to see your tax-free HRA exemption alongside the taxable portion. All inputs remain strictly in browser memory with zero server uploads.</p>
`,
  howTo: [
    "<strong>Enter Monthly Basic Salary & DA:</strong> Input your monthly Basic Salary and adjust the Dearness Allowance (DA) percentage if applicable.",
    "<strong>Enter HRA & Rent Paid:</strong> Provide the monthly HRA received from your employer and the actual monthly rent you pay.",
    "<strong>Choose City Category:</strong> Select Metro (50% limit) for Delhi, Mumbai, Chennai, or Kolkata, or Non-Metro (40% limit) for other cities.",
    "<strong>Review Monthly or Annual Breakdown:</strong> Compare all three Section 10(13A) conditions and toggle between monthly and annual totals."
  ],
  faq: [
    {
      question: "Which cities qualify as Metro for the 50% HRA limit?",
      answer: "Under Section 10(13A) and Rule 2A, only Delhi, Mumbai, Chennai, and Kolkata qualify for the 50% limit; all other Indian cities fall under the 40% Non-Metro limit."
    },
    {
      question: "Can I claim HRA exemption under the New Tax Regime?",
      answer: "No. Section 10(13A) HRA exemption is only available when filing under the Old Tax Regime. Under the New Tax Regime, HRA received is fully taxable."
    },
    {
      question: "Why is my HRA exemption ₹0 when my rent is low?",
      answer: "One of the three mandatory limits is Rent Paid minus 10% of (Basic + DA). If your rent does not exceed 10% of your Basic plus DA, that limit becomes ₹0, capping your exemption at ₹0."
    },
    {
      question: "Is my salary or rent data uploaded anywhere?",
      answer: "No. All HRA calculations run locally in your browser with zero tracking or server uploads."
    }
  ]
};
