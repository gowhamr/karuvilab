import Decimal from 'decimal.js';

export type CalculatorMode = 
  | 'simple' | 'daily' | 'monthly' | 'yearly' // Core
  | 'flat' | 'reducing' | 'amortization' | 'prepayment' // Loan
  | 'find_rate' | 'find_principal' | 'find_time' | 'rule_of_72' // Rate Utils
  | 'ear' | 'apr' | 'apy' | 'fv'; // Advanced

export interface BaseInput {
  mode: CalculatorMode;
}

export interface CoreInterestInput extends BaseInput {
  principal: number;
  rate: number; // Annual rate in percentage
  time: number; // Days for daily, Months for monthly, Years for simple/yearly
}

export interface LoanInterestInput extends BaseInput {
  principal: number;
  rate: number; // Annual rate
  time: number; // Years
  prepaymentAmount?: number;
  prepaymentFrequency?: number; // Months
}

export interface RateUtilityInput extends BaseInput {
  principal?: number;
  interest?: number;
  rate?: number;
  time?: number;
}

export interface AdvancedInput extends BaseInput {
  principal: number;
  rate: number; // Nominal rate
  time: number; // Years
  frequency: number; // Compounding frequency per year
  fees?: number; // For APR
}

export interface AmortizationRow {
  period: number;
  payment: number;
  principal: number;
  interest: number;
  balance: number;
}

export interface InterestCalculationResult {
  success: boolean;
  data?: {
    principal?: number;
    totalInterest?: number;
    finalAmount?: number;
    emi?: number;
    rate?: number;
    time?: number;
    effectiveRate?: number;
    schedule?: AmortizationRow[];
    savings?: number;
    timeSaved?: number;
  };
  error?: {
    code: string;
    message: string;
  };
}
