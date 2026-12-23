import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  EMI_URL_DEFAULTS,
  hasEmiUrlParams,
  parseEmiQueryParams,
  buildCanonicalEmiUrlPayload,
  isValidSavedEmiState,
  calculateDeterministicEmi,
} from '@/src/features/calculators/emi';
import { generateSchedule } from '@/src/lib/emi-calculations';
import { useEmiStore } from '@/src/features/emi-calculator/store';
import { copyToClipboard } from '@/src/lib/clipboard';

describe('EMI Calculator Bugfix & UX Regression Tests', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    useEmiStore.getState().resetInputs();
  });

  describe('URL parameter deduplication and legacy alias compatibility', () => {
    it('outputs only canonical keys without legacy p/r/t/n duplicates', () => {
      const payload = buildCanonicalEmiUrlPayload({
        loanAmount: 1000000,
        interestRate: 9,
        tenureMonths: 60,
        floatingRateDelta: 0,
      });

      expect(Object.keys(payload)).toEqual([
        'amount',
        'rate',
        'tenure',
        'floating',
        'prep_recurring',
        'prep_start',
      ]);
      expect(payload).toEqual({
        amount: '1000000',
        rate: '9',
        tenure: '60',
        floating: '0',
        prep_recurring: '0',
        prep_start: '1',
      });
      expect('p' in EMI_URL_DEFAULTS).toBe(false);
      expect('r' in EMI_URL_DEFAULTS).toBe(false);
      expect('t' in EMI_URL_DEFAULTS).toBe(false);
      expect('n' in EMI_URL_DEFAULTS).toBe(false);
    });

    it('reads legacy short aliases (p, r, t, n) on initial load', () => {
      const legacyParams = new URLSearchParams('p=2500000&r=10.5&n=180');
      expect(hasEmiUrlParams(legacyParams)).toBe(true);
      expect(parseEmiQueryParams(legacyParams)).toEqual({
        loanAmount: 2500000,
        interestRate: 10.5,
        tenureMonths: 180,
      });

      const tAliasParams = new URLSearchParams('p=1500000&r=10&t=84');
      expect(parseEmiQueryParams(tAliasParams)).toEqual({
        loanAmount: 1500000,
        interestRate: 10,
        tenureMonths: 84,
      });
    });

    it('prefers canonical keys over legacy aliases and ignores invalid values', () => {
      const mixed = new URLSearchParams('amount=3000000&p=1000000&rate=abc&tenure=-5&floating=2');
      expect(parseEmiQueryParams(mixed)).toEqual({
        loanAmount: 3000000,
        floatingRateDelta: 2,
      });
    });

    it('rejects out-of-bounds URL parameters exceeding engine limits', () => {
      const tooLarge = new URLSearchParams('amount=999999999999&rate=75&tenure=900&floating=40');
      expect(parseEmiQueryParams(tooLarge)).toEqual({});
    });
  });

  describe('Session state validation and store safeguards', () => {
    it('rejects corrupted or incomplete draft states', () => {
      expect(isValidSavedEmiState(null)).toBe(false);
      expect(isValidSavedEmiState({ loanAmount: 0, interestRate: 8.5, tenureMonths: 240 })).toBe(false);
      expect(isValidSavedEmiState({ loanAmount: Number.NaN, interestRate: 8.5, tenureMonths: 240 })).toBe(false);
      expect(isValidSavedEmiState({ loanAmount: 5000000, interestRate: -1, tenureMonths: 240 })).toBe(false);
      expect(isValidSavedEmiState({ loanAmount: 5000000, interestRate: 8.5, tenureMonths: 0 })).toBe(false);
      expect(isValidSavedEmiState({ loanAmount: 2000000000, interestRate: 8.5, tenureMonths: 12 })).toBe(false);
      expect(isValidSavedEmiState({ loanAmount: 5000000, interestRate: 55, tenureMonths: 12 })).toBe(false);
      expect(isValidSavedEmiState({ loanAmount: 5000000, interestRate: 8.5, tenureMonths: 700 })).toBe(false);
      expect(isValidSavedEmiState({ loanAmount: 5000000, interestRate: 0, tenureMonths: 12 })).toBe(true);
    });

    it('sanitizes zero, NaN, and out-of-bounds updates in useEmiStore.setInputs without corrupting state', () => {
      const store = useEmiStore.getState();
      store.setInputs({ loanAmount: 2500000, interestRate: 9.5, tenureMonths: 120 });
      store.setInputs({ loanAmount: 0, interestRate: -5, tenureMonths: 0 });
      store.setInputs({ loanAmount: 9000000000, interestRate: 60, tenureMonths: 700 });

      const updated = useEmiStore.getState().inputs;
      expect(updated.loanAmount).toBe(2500000);
      expect(updated.interestRate).toBe(9.5);
      expect(updated.tenureMonths).toBe(120);
    });

    it('restores feature toggles when loading a saved scenario with prepayment, moratorium, and floating delta', async () => {
      const store = useEmiStore.getState();
      store.setInputs({
        loanAmount: 3000000,
        interestRate: 8.5,
        tenureMonths: 180,
        recurringPrepayment: { amount: 5000, startMonth: 1 },
        moratorium: { months: 3, type: 'full' },
        floatingRateDelta: 1,
      });
      await store.saveScenario('Test Full Plan');
      const savedId = useEmiStore.getState().savedScenarios[0]!.id;

      store.resetInputs();
      expect(useEmiStore.getState().showPrepayment).toBe(false);
      expect(useEmiStore.getState().showMoratorium).toBe(false);
      expect(useEmiStore.getState().showFloatingRate).toBe(false);

      await store.loadScenario(savedId);
      const loaded = useEmiStore.getState();
      expect(loaded.showPrepayment).toBe(true);
      expect(loaded.showMoratorium).toBe(true);
      expect(loaded.showFloatingRate).toBe(true);
      expect(loaded.inputs.loanAmount).toBe(3000000);
    });

    it('pre-selects interest-only moratorium by default when enabling moratorium', () => {
      const store = useEmiStore.getState();
      expect(store.showMoratorium).toBe(false);
      expect(store.inputs.moratorium).toBeUndefined();

      store.toggleSection('moratorium');

      const next = useEmiStore.getState();
      expect(next.showMoratorium).toBe(true);
      expect(next.inputs.moratorium).toEqual({
        months: 3,
        type: 'interest-only',
      });
    });
  });

  describe('Clipboard helper fallback behavior', () => {
    it('uses navigator.clipboard.writeText when available', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('window', {});
      vi.stubGlobal('navigator', { clipboard: { writeText } });

      const result = await copyToClipboard('EMI Summary');
      expect(result).toBe(true);
      expect(writeText).toHaveBeenCalledWith('EMI Summary');
    });

    it('falls back to textarea + execCommand when navigator.clipboard rejects', async () => {
      const writeText = vi.fn().mockRejectedValue(new Error('Document is not focused'));
      const mockTextarea = {
        value: '',
        tabIndex: 0,
        className: '',
        parentNode: null as unknown,
        setAttribute: vi.fn(),
        focus: vi.fn(),
        select: vi.fn(),
        setSelectionRange: vi.fn(),
      };
      const appendChild = vi.fn((node: typeof mockTextarea) => {
        node.parentNode = { removeChild };
      });
      const removeChild = vi.fn();
      const execCommand = vi.fn().mockReturnValue(true);

      vi.stubGlobal('window', {});
      vi.stubGlobal('navigator', { clipboard: { writeText } });
      vi.stubGlobal('document', {
        body: { appendChild, removeChild },
        createElement: vi.fn(() => mockTextarea),
        execCommand,
      });

      const result = await copyToClipboard('https://karuvilab.com/calculators/emi-calculator/');
      expect(result).toBe(true);
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(execCommand).toHaveBeenCalledWith('copy');
      expect(mockTextarea.value).toBe('https://karuvilab.com/calculators/emi-calculator/');
      expect(removeChild).toHaveBeenCalledWith(mockTextarea);
    });

    it('returns false when both Clipboard API and execCommand fail', async () => {
      const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'));
      const mockTextarea = {
        value: '',
        tabIndex: 0,
        className: '',
        parentNode: null as unknown,
        setAttribute: vi.fn(),
        focus: vi.fn(),
        select: vi.fn(),
        setSelectionRange: vi.fn(),
      };
      const removeChild = vi.fn();
      const appendChild = vi.fn((node: typeof mockTextarea) => {
        node.parentNode = { removeChild };
      });

      vi.stubGlobal('window', {});
      vi.stubGlobal('navigator', { clipboard: { writeText } });
      vi.stubGlobal('document', {
        body: { appendChild, removeChild },
        createElement: vi.fn(() => mockTextarea),
        execCommand: vi.fn().mockReturnValue(false),
      });

      const result = await copyToClipboard('Blocked text');
      expect(result).toBe(false);
      expect(removeChild).toHaveBeenCalledWith(mockTextarea);
    });
  });

  describe('Engine mathematical edge cases (0% rate, full moratorium, same-month prepayments, negative floating)', () => {
    it('handles 0% interest rate cleanly without divide-by-zero formula text', () => {
      const res = calculateDeterministicEmi({
        loanAmount: 120000,
        annualInterestRate: 0,
        tenureMonths: 12,
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.monthlyEmi).toBe(10000);
        expect(res.data.totalInterest).toBe(0);
        expect(res.data.totalPayment).toBe(120000);
        expect(res.data.formula).toContain('0% interest');
      }
    });

    it('accounts for capitalized interest and avoids runaway balance under full moratorium', () => {
      const res = calculateDeterministicEmi({
        loanAmount: 1000000,
        annualInterestRate: 12,
        tenureMonths: 24,
        moratorium: { months: 6, type: 'full' },
      });
      expect(res.success).toBe(true);
      if (res.success) {
        const last = res.data.monthlySchedule[res.data.monthlySchedule.length - 1];
        expect(last?.endingBalance).toBe(0);
        expect(res.data.yearlySchedule[0]?.startingBalance).toBe(1000000);
        expect(res.data.totalPayment).toBeCloseTo(1000000 + res.data.totalInterest, 1);
        expect(res.data.totalInterest).toBeGreaterThan(150000);
      }
    });

    it('preserves moratorium in prepayment savings baseline and sums duplicate-month prepayments', () => {
      const res = calculateDeterministicEmi({
        loanAmount: 1000000,
        annualInterestRate: 10,
        tenureMonths: 60,
        moratorium: { months: 3, type: 'interest-only' },
        prepayments: [
          { month: 6, amount: 50000 },
          { month: 6, amount: 50000 },
        ],
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.monthlySchedule[5]?.prepaymentPaid).toBe(100000);
        expect(res.data.savings?.interestSaved).toBeGreaterThan(0);
        expect(res.data.savings?.monthsSaved).toBeGreaterThan(0);
      }
    });

    it('clamps negative effective rate to 0% in legacy generateSchedule', () => {
      const res = generateSchedule({
        loanAmount: 120000,
        interestRate: 2,
        tenureMonths: 12,
        floatingRateDelta: -5,
      });
      expect(res.totalInterest).toBe(0);
      expect(res.monthlyEmi).toBe(10000);
    });
  });
});
