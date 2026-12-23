import { ToolContent } from '../../registry/types';

export const stockAverageCalculator: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Stock Average Calculator computes your true weighted average buy price, cumulative share count, and total capital invested when you accumulate the same equity across multiple purchase tranches. Operating 100% locally in your browser with zero account logins or portfolio tracking, it answers how much an averaging-down or averaging-up order moves your break-even cost basis before you place a real trade.</p>

<p>Retail investors frequently make the mistake of taking a simple arithmetic average of buy prices across two orders. When position sizes differ, only a quantity-weighted cost basis accurately reflects your broker's holding price:</p>
<ul>
  <li><strong>Multi-Tranche Accumulation:</strong> Add as many buy rows as needed with independent share quantities and execution prices.</li>
  <li><strong>What-If Order Modeling:</strong> Add a hypothetical new tranche row to preview how buying more shares at the current market price lowers or raises your average cost basis.</li>
  <li><strong>Copyable Trade Summary:</strong> Copy total quantity, total investment, and weighted average cost to your trading journal in one click.</li>
</ul>
`,
  howTo: [
    "Enter the share quantity and buy price for your initial stock purchase in Order 1.",
    "Enter the share quantity and execution price for your second tranche in Order 2.",
    "Click Add Buy Order to include additional past purchases or simulate a planned new order.",
    "Remove extra rows anytime using the trash button, and review your weighted Average Buy Price, Total Quantity, and Total Investment.",
  ],
  faq: [
    {
      question: "How is stock average price calculated across multiple buys?",
      answer: "Each tranche's cost (Quantity × Price) is summed across all buy orders and divided by total shares: Average Price = Σ(Qty × Price) / Σ(Qty).",
    },
    {
      question: "What does 'averaging down' mean in stock investing?",
      answer: "Averaging down means buying additional shares of a stock you already own after its price falls, reducing your overall weighted cost per share so a smaller rebound reaches break-even.",
    },
    {
      question: "Can I use fractional share quantities or decimal prices?",
      answer: "Yes. Both quantity and price inputs accept decimal values and immediately recompute your weighted average up to two decimal places.",
    },
    {
      question: "Does this calculator automatically include STT, GST, or brokerage?",
      answer: "No. Enter your net effective buy price per share if you want transaction charges reflected in your weighted average cost basis.",
    },
    {
      question: "Is my share holding data uploaded or saved remotely?",
      answer: "No. Your trade quantities and prices stay exclusively in local browser memory.",
    },
  ],
  useCases: [
    "Simulating an averaging-down buy order before placing a limit order with your broker.",
    "Calculating blended cost basis across staggered SIP-style stock purchases.",
    "Verifying average holding price after pyramiding into a winning stock position (averaging up).",
    "Finding the exact total capital deployed across multiple tranches of a single ticker.",
  ],
  examples: [
    {
      label: "Equal Averaging Across Two Buys",
      input: "Order 1: 10 shares @ ₹100 | Order 2: 10 shares @ ₹50",
      output: "Total Quantity: 20 | Total Investment: ₹1,500 | Average Buy Price: ₹75",
      description: "Equal tranche quantities result in the exact midpoint between ₹100 and ₹50.",
    },
    {
      label: "Weighted Averaging Down",
      input: "Order 1: 10 shares @ ₹100 | Order 2: 40 shares @ ₹50",
      output: "Total Quantity: 50 | Total Investment: ₹3,000 | Average Buy Price: ₹60",
      description: "Buying 4x more shares at ₹50 pulls the break-even average down sharply to ₹60.",
    },
    {
      label: "Three-Tranche Accumulation",
      input: "Order 1: 10 @ ₹100 | Order 2: 5 @ ₹120 | Order 3: 15 @ ₹90",
      output: "Total Quantity: 30 | Total Investment: ₹2,950 | Average Buy Price: ₹98.33",
      description: "Handles multi-lot scaling across both upward and downward price moves.",
    },
  ],
  commonErrors: [
    {
      error: "Averaging Buy Prices Without Weighting by Share Quantity",
      fix: "Buying 10 shares at ₹100 and 100 shares at ₹50 yields ₹54.55—not ₹75—because the larger lot carries 10x the weight.",
    },
    {
      error: "Averaging Down Blindly Into Structurally Deteriorating Businesses",
      fix: "Weighted average math lowers your break-even point, but only commit more capital if company fundamentals remain sound.",
    },
  ],
  alternatives: ["SIP Calculator", "Lumpsum Calculator", "CAGR Calculator", "Percentage Calculator"],
};
