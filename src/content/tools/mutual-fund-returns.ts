import { ToolContent } from '../../registry/types';

export const mutualFundReturns: ToolContent = {
  detailedDescription: "Project mutual fund wealth growth using initial lumpsum investments, ongoing monthly SIP contributions, or both combined. Using fixed-precision decimal math and monthly compounding at your expected annual return rate, the calculator shows projected maturity value, total capital invested, cumulative gains, absolute return percentage, and a toggleable year-by-year compounding schedule. All calculations happen locally in your browser and can be shared by URL or exported to CSV.",
  howTo: [
    "Enter your Initial Lumpsum investment amount (or set to 0 for pure SIP projections).",
    "Set your Monthly SIP contribution amount alongside your Expected Annual Return (%).",
    "Choose your Investment Duration in years to compute Total Value, Total Invested, and Capital Gains.",
    "Review the year-by-year table or export the schedule as a CSV file for offline planning."
  ],
  faq: [
    {
      question: "Can I model both a lumpsum and a monthly SIP together?",
      answer: "Yes. The calculator compounds any initial lumpsum alongside every monthly SIP installment over the full investment horizon."
    },
    {
      question: "How are monthly SIP returns compounded?",
      answer: "Your expected annual rate is divided by 12 and applied monthly across the investment duration to produce each year's invested total, gains, and maturity balance."
    },
    {
      question: "Does this tool fetch live mutual fund NAV or scheme data?",
      answer: "No. Projections use your chosen constant return rate for illustrative planning. Actual mutual fund returns vary with market performance."
    },
    {
      question: "What is Absolute Return Percentage?",
      answer: "Absolute return shows total net gain divided by total money invested across the entire duration, expressed as a percentage."
    },
    {
      question: "Can I export the year-by-year mutual fund schedule?",
      answer: "Yes. You can toggle the Yearly Breakdown table directly in the workspace and download the complete schedule as a CSV file."
    }
  ],
  useCases: [
    "Projecting long-term wealth creation from combined lumpsum and monthly SIP contributions",
    "Comparing expected maturity outcomes across Equity (12%), Hybrid (9%), and Debt (7%) return assumptions",
    "Exporting year-by-year investment tables for financial goal tracking"
  ],
  examples: [
    {
      label: "Combined Lumpsum + SIP Plan",
      input: "Lumpsum ₹1,00,000 + SIP ₹5,000/mo @ 12% for 10 years",
      output: "Demonstrates compounding of existing capital alongside monthly SIP contributions"
    },
    {
      label: "Pure Monthly SIP Horizon",
      input: "Lumpsum ₹0 + SIP ₹10,000/mo @ 12% for 15 years",
      output: "Models disciplined monthly wealth accumulation over 15 years"
    },
    {
      label: "Pure Lumpsum Projection",
      input: "Lumpsum ₹5,00,000 + SIP ₹0 @ 10% for 8 years",
      output: "Shows fixed-capital compounding year by year with CSV export"
    }
  ],
  alternatives: ["SIP Calculator", "Lumpsum Calculator", "CAGR Calculator"]
};
