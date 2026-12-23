import { ToolContent } from '../../registry/types';

export const safeToSpend: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Safe-to-Spend Planner turns monthly income, fixed commitments, variable essentials, and target savings into one clear daily and weekly discretionary spending limit. Operating 100% locally in your browser with zero account signups or cloud syncing, it applies a "pay yourself first" budgeting model so your savings goal is carved out before calculating what remains for everyday spending.</p>

<p>Traditional expense trackers tell you where money went after the month is already over. By contrast, a safe-to-spend allowance gives you a forward-looking guardrail every morning:</p>
<ul>
  <li><strong>Automated Savings Carving:</strong> Reserves your chosen percentage of monthly take-home income up front before allocating discretionary cash.</li>
  <li><strong>Utilization Meter & Deficit Warning:</strong> Flags when combined fixed bills, variable estimates, and savings targets exceed 100% of monthly income so you can rebalance immediately.</li>
  <li><strong>Daily & Weekly Cadence:</strong> Converts remaining monthly surplus into an actionable 30-day daily allowance and 4.28-week weekly limit.</li>
</ul>

<p>All paycheck and household expense numbers remain private inside your browser tab.</p>
`,
  howTo: [
    "Enter your Monthly Take-Home Income after tax and statutory deductions.",
    "Input your Monthly Fixed Bills such as rent, EMIs, subscriptions, and utilities.",
    "Enter estimated Variable Expenses such as groceries, fuel, and commuting costs.",
    "Slide the Savings Goal % to lock in the share of monthly income reserved before discretionary spending.",
    "Check your Daily and Weekly Safe-to-Spend allowances and verify that Budget Utilization stays under 100%.",
  ],
  faq: [
    {
      question: "How does Safe-to-Spend calculate the daily budget?",
      answer: "It subtracts Fixed Expenses, Variable Expenses, and your Savings Goal amount (Monthly Income × Savings %) from Monthly Income, then divides the remaining balance by 30.",
    },
    {
      question: "How is the weekly allowance derived from the monthly surplus?",
      answer: "The remaining monthly budget is divided by 4.28 (the average weeks per 30-day month) to show a practical weekly limit.",
    },
    {
      question: "What happens if my expenses plus savings exceed my income?",
      answer: "The utilization indicator warns that you are over budget, displays the monthly deficit, and clamps safe daily and weekly discretionary spending to zero until bills or savings targets are adjusted.",
    },
    {
      question: "Should rent and loan EMIs go under Fixed Bills or Variable Expenses?",
      answer: "Place predictable recurring payments like rent, EMIs, insurance, and broadband under Fixed Bills, and keep fluctuating essentials like groceries or transport in Variable Expenses.",
    },
    {
      question: "Is my salary or household budget stored on any server?",
      answer: "No. Everything is computed client-side inside your browser without uploads or tracking cookies.",
    },
  ],
  useCases: [
    "Setting a daily discretionary coffee, dining, and shopping allowance.",
    "Checking whether a planned new EMI or rent increase pushes your budget over 100% utilization.",
    "Applying a 'pay yourself first' savings target before monthly lifestyle spending.",
    "Quick monthly cash-flow planning for students, freelancers, and salaried households.",
  ],
  examples: [
    {
      label: "Balanced Salaried Budget",
      input: "Income: ₹80,000 | Fixed Bills: ₹35,000 | Variable: ₹15,000 | Savings Goal: 20%",
      output: "Savings: ₹16,000 | Safe to Spend: ₹14,000/mo | Daily: ₹467 | Weekly: ₹3,271 (82.5% utilized)",
      description: "Leaves ₹467 per day for guilt-free discretionary spending after locking 20% savings.",
    },
    {
      label: "High-Savings Student / Minimalist Plan",
      input: "Income: ₹50,000 | Fixed Bills: ₹18,000 | Variable: ₹8,000 | Savings Goal: 30%",
      output: "Savings: ₹15,000 | Safe to Spend: ₹9,000/mo | Daily: ₹300 | Weekly: ₹2,103 (82.0% utilized)",
      description: "Reserves 30% upfront while maintaining a clear ₹300 daily limit.",
    },
    {
      label: "Over-Budget Deficit Warning",
      input: "Income: ₹60,000 | Fixed Bills: ₹40,000 | Variable: ₹15,000 | Savings Goal: 20% (₹12,000)",
      output: "Utilization: 111.7% | Over budget by ₹7,000/mo | Safe Daily Budget: ₹0",
      description: "Highlights a ₹7,000 shortfall so you know to trim variable spending or lower the savings target.",
    },
  ],
  commonErrors: [
    {
      error: "Entering Gross CTC Instead of Monthly In-Hand Income",
      fix: "Use actual monthly take-home bank credit after tax and EPF deductions for accurate daily limits.",
    },
    {
      error: "Ignoring Utilization Above 100%",
      fix: "When Budget Utilization exceeds 100%, discretionary spending is zero—adjust fixed bills, variable expenses, or savings % until below 100%.",
    },
  ],
  alternatives: ["Expense Split Calculator", "SIP Calculator", "Percentage Calculator"],
};
