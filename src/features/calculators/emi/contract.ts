import { ToolContract } from '@/src/webmcp/types';
import { calculateDeterministicEmi } from './engine';
import { EmiCalculationInput, EmiCalculationResponse } from './types';

export const emiContract: ToolContract<EmiCalculationInput, EmiCalculationResponse> = {
  name: 'calculate_emi',
  description: 'Calculates EMI (Equated Monthly Installment) for loans, supporting prepayments, moratoriums, and amortization schedules.',
  schema: {
    type: 'object',
    properties: {
      loanAmount: { type: 'number', description: 'Total principal loan amount (1 to 1,000,000,000).', minimum: 1, maximum: 1000000000 },
      annualInterestRate: { type: 'number', description: 'Annual interest rate in percent (0 to 50).', minimum: 0, maximum: 50 },
      tenureMonths: { type: 'number', description: 'Total loan tenure in months (1 to 600).', minimum: 1, maximum: 600 },
      floatingRateDelta: { type: 'number', description: 'Optional floating interest rate adjustment in percent.' },
      recurringPrepayment: {
        type: 'object',
        description: 'Optional recurring extra monthly principal payment.',
        properties: {
          amount: { type: 'number', minimum: 0 },
          startMonth: { type: 'number', minimum: 1 },
        },
      },
      moratorium: {
        type: 'object',
        description: 'Optional initial repayment holiday configuration.',
        properties: {
          months: { type: 'number', minimum: 0, maximum: 120 },
          type: { type: 'string', enum: ['interest-only', 'full'] },
        },
      },
      prepayments: {
        type: 'array',
        description: 'Optional list of one-time lump-sum prepayments by month number.',
        items: {
          type: 'object',
          properties: {
            month: { type: 'number', minimum: 1 },
            amount: { type: 'number', minimum: 0 },
          },
          required: ['month', 'amount'],
        },
      },
    },
    required: ['loanAmount', 'annualInterestRate', 'tenureMonths']
  },
  execute: (input) => {
    return calculateDeterministicEmi(input);
  }
};
