import { ToolContent } from '../../registry/types';

export const swpCalculator: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Systematic Withdrawal Plan (SWP) Calculator models how a lump-sum mutual fund investment behaves when you draw a fixed monthly income while the remaining balance stays invested and compounds monthly. Built for client-side execution with zero uploads or tracking telemetry, it computes final corpus balance, total cash withdrawn, net profit or drawdown, and a year-by-year withdrawal table.</p>

<p>During retirement or a sabbatical, withdrawing at a fixed nominal rate while returns fluctuate determines whether your corpus grows indefinitely or runs dry before your target horizon:</p>
<ul>
  <li><strong>Month-by-Month Compounding Loop:</strong> Credits monthly return (Annual Return / 12) to your remaining balance and deducts up to the scheduled monthly withdrawal, capping the final payout automatically if the corpus approaches zero.</li>
  <li><strong>Early Depletion Tracking:</strong> Reports how long your corpus lasts if monthly withdrawals exceed portfolio growth.</li>
  <li><strong>Yearly Breakdown Schedule:</strong> Toggle the annual table to verify cumulative withdrawals and year-end closing balances over horizons up to 30 years.</li>
</ul>

<p>All portfolio simulations execute instantaneously inside your browser without storing personal wealth metrics.</p>
`,
  howTo: [
    "Enter or slide your Total Investment (initial lump-sum corpus available for withdrawal).",
    "Choose your target Monthly Withdrawal amount to simulate regular pension-style payouts.",
    "Set your Expected Annual Return (%) based on debt, hybrid, or balanced advantage fund allocations.",
    "Select the Withdrawal Duration in years and inspect Total Withdrawn, Final Balance, and Yearly Breakdown.",
  ],
  faq: [
    {
      question: "How does an SWP work compared to dividend payouts?",
      answer: "In an SWP, you redeem a fixed rupee amount of mutual fund units each month regardless of dividend announcements, giving predictable cash flow while remaining units stay invested.",
    },
    {
      question: "When does an SWP corpus deplete before the end of the tenure?",
      answer: "Your corpus shrinks and eventually hits zero if your monthly withdrawal rate exceeds the portfolio's monthly return. Keep annual withdrawals conservative relative to expected net return.",
    },
    {
      question: "Why can the Final Balance be higher than the initial corpus?",
      answer: "If your investment earns more each year than you withdraw (for example, 9% return on ₹1 Crore with ₹60,000 monthly withdrawals = 7.2% yearly draw), the surplus compounds inside the fund.",
    },
    {
      question: "Does this SWP calculator deduct capital gains tax or exit loads?",
      answer: "No. This planner models pre-tax portfolio cash flow and compounding. Capital gains tax applies only to the gain portion of redeemed units under prevailing tax rules.",
    },
    {
      question: "Is my corpus size or withdrawal schedule uploaded anywhere?",
      answer: "No. All simulations run offline in your browser with zero server calls.",
    },
  ],
  useCases: [
    "Generating a predictable monthly retirement pension from a mutual fund corpus.",
    "Testing whether a ₹50 Lakh or ₹1 Crore corpus survives 20–25 years of fixed withdrawals.",
    "Modeling sabbatical or career-break monthly living cash flow.",
    "Comparing conservative 4%–6% annual withdrawal rates against aggressive payouts.",
  ],
  examples: [
    {
      label: "Sustainable Retirement Pension Draw",
      input: "Corpus: ₹50,00,000 | Monthly Withdrawal: ₹35,000 | Return: 8% | Duration: 20 Years",
      output: "Total Withdrawn: ₹84,00,000 | Final Balance: ₹40,18,299",
      description: "Draws ₹84 Lakh over 20 years while retaining over ₹40 Lakh at the end of year 20.",
    },
    {
      label: "Accelerated Drawdown (Corpus Exhaustion)",
      input: "Corpus: ₹30,00,000 | Monthly Withdrawal: ₹40,000 | Return: 8% | Duration: 15 Years",
      output: "Total Withdrawn: ₹41,72,760 | Final Balance: ₹0 (Depletes before year 15)",
      description: "Withdrawing 16% per year against 8% annual return exhausts principal before year 15.",
    },
    {
      label: "Wealth-Preserving Perpetual-Style SWP",
      input: "Corpus: ₹1,00,00,000 | Monthly Withdrawal: ₹60,000 | Return: 9% | Duration: 25 Years",
      output: "Total Withdrawn: ₹1,80,00,000 | Final Balance: ₹2,68,16,829",
      description: "Modest 7.2% initial draw against 9% return allows both steady income and corpus appreciation.",
    },
  ],
  commonErrors: [
    {
      error: "Setting High Equity Returns (15%+) Without Accounting for Sequence Risk",
      fix: "Market crashes early in retirement can deplete a portfolio faster than flat-rate models predict; stress-test at 7%–9% expected return.",
    },
    {
      error: "Overlooking Inflation on Fixed Monthly Withdrawals",
      fix: "A fixed ₹35,000 withdrawal loses purchasing power over 20 years; ensure your initial draw leaves room for periodic increases.",
    },
  ],
  alternatives: ["Retirement Planner", "SIP Calculator", "FD Calculator", "Lumpsum Calculator"],
};
