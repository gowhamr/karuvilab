import { ToolContent } from '../../registry/types';

export const retirementCalculator: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Retirement Planner estimates the total nest egg (retirement corpus) required to sustain your current household lifestyle after you stop earning a paycheck. Running entirely in your browser with zero server uploads or tracking, it models inflation compounding before retirement and real inflation-adjusted returns throughout your post-retirement drawdown phase.</p>

<p>Most basic retirement calculators only multiply your current monthly spending by 12 and ignore how inflation erodes purchasing power over multi-decade horizons. At 6% annual inflation, ₹50,000 in monthly expenses today grows to over ₹2,87,000 per month 30 years later. To sustain that inflated expense stream without running out of money early, the planner solves two steps:</p>
<ul>
  <li><strong>Pre-Retirement Expense Compounding:</strong> Projects your current monthly expenses to your chosen retirement age using compound annual inflation.</li>
  <li><strong>Real Return Annuity Modeling:</strong> Derives the Fisher real annual return rate ((1 + post-retirement return) / (1 + inflation) − 1) and computes the Present Value of an annuity lasting until your life expectancy.</li>
  <li><strong>Sensitivity Testing:</strong> Adjust retirement age, inflation, and conservative post-retirement yield interactively to see how delaying retirement by 3–5 years or reducing inflation exposure changes your required corpus.</li>
</ul>

<p>All numbers stay strictly in local browser memory so you can plan confidential family finances offline and risk-free.</p>
`,
  howTo: [
    "Set your Current Age and planned Retirement Age using the interactive sliders.",
    "Enter your Current Monthly Household Expenses that you want to sustain in retirement.",
    "Adjust expected Life Expectancy to define how many years the corpus must fund.",
    "Configure Annual Inflation Rate and expected Post-Retirement Return under Assumptions.",
    "Review the Required Retirement Corpus and future monthly expense at retirement, then copy the summary if needed.",
  ],
  faq: [
    {
      question: "Why does inflation dramatically increase the retirement corpus?",
      answer: "Inflation compounds every year before and during retirement. For instance, ₹50,000 in monthly expenses today becomes ₹2,87,175 per month in 30 years at 6% annual inflation.",
    },
    {
      question: "What is the real rate of return used in this planner?",
      answer: "The real rate of return adjusts investment yield for inflation using ((1 + nominal return) / (1 + inflation)) - 1. If post-retirement return is 8% and inflation is 6%, your real purchasing-power return is roughly 1.89% per year.",
    },
    {
      question: "Does the calculated corpus leave behind an inheritance?",
      answer: "No. The present-value annuity calculation assumes the principal and returns are drawn down completely by the end of your specified life expectancy.",
    },
    {
      question: "What happens if post-retirement returns equal the inflation rate?",
      answer: "When real return equals zero, your corpus earns just enough to keep pace with rising living costs, so the required corpus equals your annual inflated expenses multiplied by your retirement duration.",
    },
    {
      question: "Is my age or expense data saved or sent to any server?",
      answer: "No. Every calculation runs locally inside your browser with zero analytics or server storage.",
    },
  ],
  useCases: [
    "Estimating a long-term financial independence (FIRE) corpus target adjusted for inflation.",
    "Comparing retiring at age 50 versus age 60 and seeing the expense impact.",
    "Stress-testing retirement readiness under lower post-retirement fixed-income returns.",
    "Evaluating how a 1% increase in annual inflation changes long-term savings targets.",
  ],
  examples: [
    {
      label: "Standard Retirement at Age 60",
      input: "Age: 30 | Retire: 60 | Expenses: ₹50,000/mo | Life Expectancy: 85 | Inflation: 6% | Return: 8%",
      output: "Expense at Retirement: ₹2,87,175/mo | Required Corpus: ₹6,81,82,471 (25 retirement years)",
      description: "Baseline 30-year accumulation and 25-year drawdown plan.",
    },
    {
      label: "Early Retirement (Age 50)",
      input: "Age: 25 | Retire: 50 | Expenses: ₹60,000/mo | Life Expectancy: 85 | Inflation: 6% | Return: 8%",
      output: "Expense at Retirement: ₹2,57,512/mo | Required Corpus: ₹7,86,38,729 (35 retirement years)",
      description: "Retiring earlier increases drawdown duration to 35 years, requiring a larger corpus.",
    },
    {
      label: "Conservative Zero-Real-Return Plan",
      input: "Age: 40 | Retire: 60 | Expenses: ₹80,000/mo | Life Expectancy: 85 | Inflation: 6% | Return: 6%",
      output: "Expense at Retirement: ₹2,56,571/mo | Required Corpus: ₹7,69,71,251 (25 retirement years)",
      description: "When portfolio yield matches inflation, required corpus equals 25 years of inflated expenses.",
    },
  ],
  commonErrors: [
    {
      error: "Setting Retirement Age Below or Equal to Current Age",
      fix: "Ensure retirement age is strictly greater than current age and below life expectancy so accumulation and drawdown spans stay positive.",
    },
    {
      error: "Assuming Pre-Retirement Equity Returns After Retiring",
      fix: "Use a conservative post-retirement return (7%–8%) to account for shifting into safer debt and hybrid income assets.",
    },
  ],
  alternatives: ["SWP Calculator", "SIP Calculator", "PPF Calculator", "NPS Calculator"],
};
