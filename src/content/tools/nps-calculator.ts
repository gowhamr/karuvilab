import { ToolContent } from '../../registry/types';

export const npsCalculator: ToolContent = {
  detailedDescription: `
# KaruviLab Elite Learning Hub: The National Pension System (NPS) & Taxation Math

Welcome to the engineering guide to the NPS. This handbook breaks down the government’s complex macroeconomic strategy to shift retirement risk from the State onto the Citizen, and the tax loopholes embedded to incentivize it.

---

## 1. Prerequisites: Defined Benefit vs Defined Contribution

Historically, governments and corporations offered **Pensions (Defined Benefit)**. If you worked for 30 years, they guaranteed you a specific monthly payout until you died. 
**The Problem:** People started living to 90 years old. The mathematical liabilities bankrupted cities and corporations. 

**The Solution:** The shift to **Defined Contribution** systems (like the NPS in India, or the 401k in the USA).
Under NPS, the government guarantees absolutely nothing. You contribute your own money, it is invested in the stock market (Equities/Bonds), and whatever amount it grows to is what you get. The risk is 100% transferred to you.

---

## 2. Core Concepts: The Tier System

NPS operates on a strict two-tier architecture:

### Tier-I (The Lockdown)
- **Rules:** The money is mathematically locked. You cannot withdraw the principal until you are 60 years old.
- **Incentive:** To force you into this lockdown, the government offers massive tax deductions (up to ₹2 Lakhs under Section 80C + 80CCD(1B)).
- **The Catch:** When you turn 60, you are legally forbidden from withdrawing 100% of your money. You **must** use at least 40% of the corpus to purchase a commercial Annuity (a monthly pension).

### Tier-II (The Liquid Account)
- **Rules:** Operates exactly like a standard mutual fund. You can withdraw anytime without penalties.
- **Incentive:** None. You receive absolutely zero tax benefits for investing in Tier-II.

---

## 3. Mathematical Foundations: The EEE vs EET Taxation Model

When evaluating retirement instruments, financial engineers classify them by when they are taxed:
- **E (Exempt):** Your initial contribution is tax-free.
- **E (Exempt):** Your interest/growth is tax-free.
- **E (Exempt):** Your final withdrawal at age 60 is tax-free.

The Public Provident Fund (PPF) is an **EEE** instrument (perfectly tax-free). 
For years, the NPS was an **EET (Taxable at withdrawal)** instrument, which made it terrible. However, recent legal amendments have transformed NPS into a quasi-EEE instrument: the 60% lumpsum withdrawal at age 60 is now entirely tax-free. 
*(Note: The 40% annuity generates a monthly pension, which is added to your income and taxed at your marginal rate in retirement).*

---

## 4. Engineering Challenge: The Auto-Choice Algorithm

NPS requires your money to be split between Equity (Stocks) and Debt (Bonds).

If a user selects the **Auto-Choice Lifecycle Fund**, the NPS backend executes a deterministic rebalancing algorithm on the user's birthday every year.
- **Age 30:** 75% Equity (High Risk, Maximum Growth).
- **Age 35+:** The algorithm automatically sells 2.5% of the Equity every year and buys safe Debt bonds.
- **Age 55:** The portfolio has been aggressively shifted to 15% Equity and 85% Debt to protect the corpus from a sudden stock market crash right before retirement.

---

## 5. Production Workflows

- **Corporate Payroll APIs:** Modern HR platforms integrate directly with the central NPS infrastructure (CRA). When an employee opts for Corporate NPS, the payroll backend automatically diverts up to 10% of the Basic Salary directly to the NPS Trust *before* calculating taxes, bypassing the standard tax brackets entirely.

---

## 6. Interactive Quiz

**Beginner:**
1. Can I withdraw all my money from my primary NPS account (Tier-I) whenever I want? *(Answer: No. The money is strictly locked until age 60, with only rare exceptions for medical emergencies).*

**Intermediate:**
2. At age 60, what happens to your massive NPS corpus? *(Answer: You are allowed to withdraw a maximum of 60% as a tax-free lumpsum. The government legally forces you to use the remaining 40% to purchase a lifelong monthly annuity).*

**Advanced:**
3. Why did governments abandon traditional Pensions in favor of systems like NPS? *(Answer: Traditional defined-benefit pensions became mathematical liabilities as lifespans increased, threatening state bankruptcy. Systems like NPS shift 100% of the investment and longevity risk onto the individual citizen).*

---

`,
  howTo: [
    "Enter your Monthly Contribution toward your NPS Tier-I account.",
    "Select your Current Age between 18 and 59 (maturity is fixed at age 60).",
    "Set your Expected Annual Return (%) and Target Annuity Rate (%).",
    "Review Total Corpus, 60% Lumpsum Withdrawal, 40% Annuity Corpus, Estimated Monthly Pension, or export the summary."
  ],
  faq: [
    {
      question: "How does the NPS maturity split work at age 60?",
      answer: "At age 60, up to 60% of the accumulated NPS corpus can be withdrawn as a lumpsum, while at least 40% must be allocated to an annuity plan that generates a regular pension."
    },
    {
      question: "How is the monthly pension estimated?",
      answer: "The calculator multiplies the 40% annuity corpus by your chosen annuity rate and divides by 12 months. Actual payouts depend on the annuity provider and plan type selected at retirement."
    },
    {
      question: "Does the calculator require any personal financial account connection?",
      answer: "No. All monthly compounding projections run locally in your browser with zero uploads or tracking."
    },
    {
      question: "How does starting earlier change the retirement corpus?",
      answer: "Because monthly contributions compound until age 60, adding years to your contribution horizon increases compounding duration much more than proportional contribution hikes later in life."
    },
    {
      question: "What expected return rate should I use?",
      answer: "Depending on your equity-to-debt allocation across Tier-I schemes, users typically model conservative (8%), balanced (10%), or growth-tilted (12%) annual returns."
    }
  ],
  useCases: [
    "Salaried employees estimating retirement lumpsum and monthly pension under Corporate or Individual NPS",
    "Young professionals comparing how delaying contributions affects corpus at age 60",
    "Retiring planners testing different annuity rates for post-60 cash flow"
  ],
  examples: [
    {
      label: "Early Career Planner",
      input: "Age 25 | Monthly ₹5,000 | 10% Return | 6% Annuity",
      output: "35-year compounding horizon showing large lumpsum + monthly pension split at age 60"
    },
    {
      label: "Mid-Career Catch-Up",
      input: "Age 40 | Monthly ₹15,000 | 10% Return | 6% Annuity",
      output: "20-year horizon highlighting total investment vs wealth gained and 60/40 split"
    },
    {
      label: "Conservative Allocation",
      input: "Age 35 | Monthly ₹10,000 | 8% Return | 5.5% Annuity",
      output: "Lower-volatility projection with conservative pension yield"
    }
  ],
  commonErrors: [
    {
      error: "Treating the entire maturity corpus as withdrawable cash",
      fix: "At least 40% of the NPS Tier-I corpus is locked for annuity purchase at age 60; only up to 60% is modeled as a lumpsum withdrawal."
    }
  ],
  alternatives: ["Retirement Calculator", "SIP Calculator"]
};
