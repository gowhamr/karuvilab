import { ToolContract } from '@/src/webmcp/types';
import { calculateSalary } from './engine';
import { SalaryCalculationInput, SalaryCalculationResponse } from './types';

export const salaryContract: ToolContract<SalaryCalculationInput, SalaryCalculationResponse> = {
  name: 'calculate_salary_tax',
  description: 'Calculates Indian Income Tax (Old vs New Regime) and provides a detailed breakdown of CTC, deductions, and net take-home salary.',
  schema: {
    type: 'object',
    properties: {
      ctc: { type: 'number', description: 'Cost to Company (Annual Gross Package in INR).' },
      grossSalary: { type: 'number', description: 'Optional alias for annual CTC.' },
      regime: { type: 'string', enum: ['new', 'old'], description: 'Tax regime to evaluate (new or old).' },
      basicSalaryPercent: { type: 'number', description: 'Basic salary as a percentage of CTC (typically 40 or 50).' },
      hraPercent: { type: 'number', description: 'HRA as a percentage of Basic Pay (typically 40 or 50).' },
      includePf: { type: 'boolean', description: 'Whether to include 12% Employee & Employer EPF.' },
      includeProfessionalTax: { type: 'boolean', description: 'Whether to include annual Professional Tax.' },
      professionalTaxAmount: { type: 'number', description: 'Custom annual Professional Tax amount in INR (default 2400).' },
      customDeductions80C: { type: 'number', description: 'Section 80C deductions (max 1,50,000) for Old Regime.' },
      customDeductions80D: { type: 'number', description: 'Section 80D health insurance deductions for Old Regime.' },
      customHraExemption: { type: 'number', description: 'Section 10(13A) HRA exemption amount for Old Regime.' },
      otherDeductions: { type: 'number', description: 'Additional Old Regime deductions such as Section 24(b) home loan interest.' }
    },
    required: ['ctc']
  },
  execute: (input) => {
    return calculateSalary(input);
  }
};
