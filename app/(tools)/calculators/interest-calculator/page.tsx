import { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import { TrustIndicators } from "@/components/ui/TrustIndicators";
import InterestCalculatorClientWrapper from "./InterestCalculatorClientWrapper";

export const metadata: Metadata = generateToolMetadata("interest-calculator");

// BUG-05: PascalCase — React component naming convention
export default function Page() {
  const cat = CATEGORIES.find(c => c.id === "calculators")!;
  
  return (
    <ToolShell
      title="Interest Calculator"
      description="Comprehensive calculator for 16 interest modes: Simple, Loan Amortization, APY, EAR, and more."
      category={cat}
      toolId="interest-calculator"
    >
      <InterestCalculatorClientWrapper />

      <div className="mt-8 mb-4">
        <TrustIndicators />
      </div>

      <LearningHub title="Understanding Interest Mechanics">
        
        <LearningSection type="architecture" title="Core vs. Loan Interest">
          <p><strong>Core Interest</strong> (like Simple Interest) calculates yield purely on the principal. The principal does not change over time.</p>
          <p className="mt-2"><strong>Loan Interest</strong> involves a reducing balance. Every time you make an EMI (Equated Monthly Installment) payment, part of it goes toward paying down the principal, and part pays the interest. Over time, the interest portion of your EMI shrinks, and the principal portion grows.</p>
        </LearningSection>
        
        <LearningSection type="api" title="Key Formulas">
          <p>The math behind the calculators:</p>
          <ul className="list-disc pl-5 mt-2 space-y-2">
            <li><strong>Simple Interest:</strong> <code>I = P * R * T / 100</code></li>
            <li><strong>Rule of 72:</strong> <code>Years to Double = 72 / Annual Rate</code></li>
            <li><strong>Effective Annual Rate (EAR):</strong> <code>EAR = (1 + r/n)^n - 1</code></li>
          </ul>
        </LearningSection>

        <LearningSection type="performance" title="APR vs APY">
          <p><strong>APR (Annual Percentage Rate)</strong> is the cost of borrowing money. It includes the interest rate plus any fees you have to pay to get the loan (like origination fees).</p>
          <p className="mt-2"><strong>APY (Annual Percentage Yield)</strong> is what you earn on your money. It takes compounding into account. A 5% rate compounded daily will have a higher APY than a 5% rate compounded annually.</p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget 
            questions={[
              {
                question: "What does the Rule of 72 estimate?",
                options: [
                  "The exact interest paid over 72 months",
                  "The time it takes for an investment to double",
                  "The highest APR legally allowed",
                  "The ratio of principal to interest in an EMI"
                ],
                correctIndex: 1,
                explanation: "Dividing 72 by the annual interest rate gives a remarkably accurate estimate of how many years it will take to double your money."
              },
              {
                question: "In a reducing balance loan (amortization), what happens over time?",
                options: [
                  "Your EMI amount decreases every month",
                  "The interest portion of your EMI increases",
                  "The principal portion of your EMI increases",
                  "You only pay interest at the very end"
                ],
                correctIndex: 2,
                explanation: "As you pay down the balance, the interest charged each month shrinks, allowing more of your fixed EMI to go toward the principal."
              }
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
