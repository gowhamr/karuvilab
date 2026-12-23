import type { EmiInputs } from '@/src/lib/emi-calculations';

export type EmiUrlPayload = {
  amount: string;
  rate: string;
  tenure: string;
  floating: string;
  prep_recurring: string;
  prep_start: string;
};

export const EMI_URL_DEFAULTS: EmiUrlPayload = {
  amount: '5000000',
  rate: '8.5',
  tenure: '240',
  floating: '0',
  prep_recurring: '0',
  prep_start: '1',
};

interface SearchParamReader {
  get(name: string): string | null;
}

const EMI_PARAM_KEYS = ['amount', 'rate', 'tenure', 'floating', 'prep_recurring', 'prep_start', 'p', 'r', 't', 'n'] as const;

export function hasEmiUrlParams(searchParams: SearchParamReader): boolean {
  return EMI_PARAM_KEYS.some((key) => searchParams.get(key) !== null);
}

/**
 * Parses canonical EMI query parameters with backward-compatible fallback
 * for legacy short aliases (`p`, `r`, `t`, `n`).
 */
export function parseEmiQueryParams(searchParams: SearchParamReader): Partial<EmiInputs> {
  const rawAmt = searchParams.get('amount') ?? searchParams.get('p');
  const rawRate = searchParams.get('rate') ?? searchParams.get('r');
  const rawTenure = searchParams.get('tenure') ?? searchParams.get('t') ?? searchParams.get('n');
  const rawFloating = searchParams.get('floating');
  const rawPrepRec = searchParams.get('prep_recurring');
  const rawPrepStart = searchParams.get('prep_start');

  const updates: Partial<EmiInputs> = {};

  if (rawAmt !== null) {
    const parsed = Number(rawAmt);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 1000000000) {
      updates.loanAmount = parsed;
    }
  }
  if (rawRate !== null) {
    const parsed = Number(rawRate);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 50) {
      updates.interestRate = parsed;
    }
  }
  if (rawTenure !== null) {
    const parsed = Number(rawTenure);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 600) {
      updates.tenureMonths = Math.round(parsed);
    }
  }
  if (rawFloating !== null) {
    const parsed = Number(rawFloating);
    if (Number.isFinite(parsed) && parsed >= -20 && parsed <= 20) {
      updates.floatingRateDelta = parsed;
    }
  }
  if (rawPrepRec !== null) {
    const parsedRec = Number(rawPrepRec);
    const parsedStart = rawPrepStart !== null ? Number(rawPrepStart) : 1;
    if (Number.isFinite(parsedRec) && parsedRec > 0 && parsedRec <= 100000000) {
      updates.recurringPrepayment = {
        amount: parsedRec,
        startMonth:
          Number.isFinite(parsedStart) && parsedStart >= 1
            ? Math.min(600, Math.floor(parsedStart))
            : 1,
      };
    }
  }

  return updates;
}

/**
 * Builds canonical URL state payload without duplicate legacy aliases.
 */
export function buildCanonicalEmiUrlPayload(inputs: EmiInputs): EmiUrlPayload {
  return {
    amount: String(inputs.loanAmount > 0 ? inputs.loanAmount : 5000000),
    rate: String(inputs.interestRate >= 0 ? inputs.interestRate : 8.5),
    tenure: String(inputs.tenureMonths >= 1 ? inputs.tenureMonths : 240),
    floating: String(inputs.floatingRateDelta ?? 0),
    prep_recurring: String(inputs.recurringPrepayment?.amount ?? 0),
    prep_start: String(inputs.recurringPrepayment?.startMonth ?? 1),
  };
}

/**
 * Validates persisted EMI draft state before hydrating it from session storage.
 */
export function isValidSavedEmiState(state: unknown): state is EmiInputs {
  if (!state || typeof state !== 'object') return false;
  const candidate = state as Partial<EmiInputs>;
  const baseValid =
    typeof candidate.loanAmount === 'number' &&
    Number.isFinite(candidate.loanAmount) &&
    candidate.loanAmount > 0 &&
    candidate.loanAmount <= 1000000000 &&
    typeof candidate.interestRate === 'number' &&
    Number.isFinite(candidate.interestRate) &&
    candidate.interestRate >= 0 &&
    candidate.interestRate <= 50 &&
    typeof candidate.tenureMonths === 'number' &&
    Number.isFinite(candidate.tenureMonths) &&
    candidate.tenureMonths >= 1 &&
    candidate.tenureMonths <= 600;

  if (!baseValid) return false;
  if (
    candidate.floatingRateDelta !== undefined &&
    (typeof candidate.floatingRateDelta !== 'number' || !Number.isFinite(candidate.floatingRateDelta))
  ) {
    return false;
  }
  return true;
}
