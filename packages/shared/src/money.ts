/**
 * Money helpers for integer paise.
 * Zero floating-point arithmetic is used on paise values.
 */

const VALID_RUPEES_RE = /^\d+(?:\.\d{1,2})?$/;

/**
 * Convert typed rupee text (for example "5,000", "₹5000.50", "12.5") into integer paise.
 * Returns null if the text is empty, negative, has more than 2 decimal places, or is unsafe.
 */
export function toPaise(rupeesText: string): number | null {
  if (typeof rupeesText !== 'string') return null;

  let cleaned = rupeesText.trim();
  if (cleaned.startsWith('₹')) {
    cleaned = cleaned.slice(1).trim();
  }
  cleaned = cleaned.replaceAll(',', '').replaceAll(/\s+/g, '');

  if (!VALID_RUPEES_RE.test(cleaned)) {
    return null;
  }

  const [wholePart, fracPart = ''] = cleaned.split('.');
  const paiseDigits = fracPart.padEnd(2, '0');
  const combined = `${wholePart}${paiseDigits}`.replace(/^0+(?=\d)/, '');

  const value = Number(combined);
  if (!Number.isSafeInteger(value) || value < 0) {
    return null;
  }
  return value;
}

function groupIndianDigits(digits: string): string {
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) {
    groups.unshift(rest);
  }
  return `${groups.join(',')},${lastThree}`;
}

export interface FormatINROptions {
  showSymbol?: boolean;
}

/**
 * Format integer paise using Indian digit grouping.
 * Whole rupee amounts omit decimals ("₹5,000"); non-zero paise show 2 decimals ("₹5,000.50").
 */
export function formatINR(paise: number, options?: FormatINROptions): string {
  if (!Number.isInteger(paise) || !Number.isSafeInteger(paise)) {
    throw new RangeError(`Expected integer paise, received: ${String(paise)}`);
  }

  const showSymbol = options?.showSymbol ?? true;
  const isNegative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.trunc(abs / 100);
  const remainder = abs % 100;

  const grouped = groupIndianDigits(String(rupees));
  const amount = remainder === 0 ? grouped : `${grouped}.${String(remainder).padStart(2, '0')}`;
  const symbol = showSymbol ? '₹' : '';

  return isNegative ? `-${symbol}${amount}` : `${symbol}${amount}`;
}

/**
 * Sum integer paise values safely without inline arithmetic in UI components.
 */
export function sumPaise(amounts: readonly number[]): number {
  let total = 0;
  for (const amount of amounts) {
    if (!Number.isSafeInteger(amount)) {
      throw new RangeError(`Expected integer paise, received: ${String(amount)}`);
    }
    total += amount;
    if (!Number.isSafeInteger(total)) {
      throw new RangeError('Sum exceeds safe integer range');
    }
  }
  return total;
}

/**
 * Returns the remaining balance after subtracting an amount (both integer paise).
 * Used by screens to preview "Balance after this payment" without doing inline money math.
 */
export function balanceAfter(balancePaise: number, amountPaise: number): number {
  if (!Number.isInteger(balancePaise) || !Number.isSafeInteger(balancePaise)) {
    throw new RangeError(`Expected integer paise for balance, received: ${String(balancePaise)}`);
  }
  if (!Number.isInteger(amountPaise) || !Number.isSafeInteger(amountPaise)) {
    throw new RangeError(`Expected integer paise for amount, received: ${String(amountPaise)}`);
  }
  return balancePaise - amountPaise;
}

/**
 * Balance left after an amount, never below zero (D-078): `balanceAfter` with a floor of 0, so an
 * amount above the figure gives 0, not a negative number. Screens use it for "Balance after this
 * payment" and for the paid figure after a refund.
 */
export function balanceAfterNotBelowZero(balancePaise: number, amountPaise: number): number {
  return Math.max(0, balanceAfter(balancePaise, amountPaise));
}

/**
 * True when an amount is above a limit, both in integer paise (D-078). Screens use it for the amount
 * checks that docs/09 names: an amount above the balance, and a refund above the amount paid.
 */
export function exceedsPaise(amountPaise: number, limitPaise: number): boolean {
  if (!Number.isInteger(amountPaise) || !Number.isSafeInteger(amountPaise)) {
    throw new RangeError(`Expected integer paise for amount, received: ${String(amountPaise)}`);
  }
  if (!Number.isInteger(limitPaise) || !Number.isSafeInteger(limitPaise)) {
    throw new RangeError(`Expected integer paise for limit, received: ${String(limitPaise)}`);
  }
  return amountPaise > limitPaise;
}

function assertPaise(value: number, what: string): void {
  if (!Number.isInteger(value) || !Number.isSafeInteger(value)) {
    throw new RangeError(`Expected integer paise for ${what}, received: ${String(value)}`);
  }
}

/**
 * The fee to pay once a discount is given (BR-FEE-18, D-095): the fee before the discount less the
 * discount. Screens use it for "Fee to pay"; they compare a discount with the fee before it with
 * `exceedsPaise`, and the fee with the amount already paid the same way.
 */
export function feeAfterDiscount(feeBeforeDiscountPaise: number, discountPaise: number): number {
  assertPaise(feeBeforeDiscountPaise, 'the fee before the discount');
  assertPaise(discountPaise, 'the discount');
  return feeBeforeDiscountPaise - discountPaise;
}

/**
 * The fee before any discount, from the fee to pay and the discount now given (BR-FEE-18): what the
 * profile's discount dialog shows as "Fee before discount".
 */
export function feeBeforeDiscount(feePaise: number, discountPaise: number): number {
  assertPaise(feePaise, 'the fee');
  assertPaise(discountPaise, 'the discount');
  return feePaise + discountPaise;
}

/**
 * Whole rupees of an amount in paise, rounded, for chart bars and axes only. Money text is always
 * shown with formatINR, never with this.
 */
export function paiseToWholeRupees(paise: number): number {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Expected integer paise, received: ${String(paise)}`);
  }
  return Math.round(paise / 100);
}

/**
 * Extra classes with their fee (BR-CLS-11, D-073): the fee added, the new balance and the new total
 * of classes. Screens show these numbers; they never work them out.
 */
export function extraClassesSummary(input: {
  count: number;
  feePerClassPaise: number;
  balancePaise: number;
  totalClasses: number;
}): { addedFeePaise: number; newBalancePaise: number; newTotalClasses: number } {
  for (const value of [input.count, input.feePerClassPaise, input.balancePaise, input.totalClasses]) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`Expected an integer, received: ${String(value)}`);
    }
  }
  const addedFeePaise = input.count * input.feePerClassPaise;
  return {
    addedFeePaise,
    newBalancePaise: input.balancePaise + addedFeePaise,
    newTotalClasses: input.totalClasses + input.count,
  };
}

/**
 * Price of one litre in whole paise, for the petrol list (docs/09 SCR-MONEY). The API keeps litres
 * in thousandths (`litres_milli`). Returns null when there are no litres.
 */
export function pricePerLitrePaise(amountPaise: number, litresMilli: number): number | null {
  if (!Number.isSafeInteger(amountPaise)) {
    throw new RangeError(`Expected integer paise for amount, received: ${String(amountPaise)}`);
  }
  if (!Number.isSafeInteger(litresMilli)) {
    throw new RangeError(
      `Expected integer thousandths for litres, received: ${String(litresMilli)}`,
    );
  }
  if (litresMilli <= 0) return null;
  return Math.round((amountPaise * 1000) / litresMilli);
}

export interface PercentChangeResult {
  percent: number;
  direction: 'up' | 'down' | 'flat';
}

/**
 * Returns the rounded percentage change from `previous` to `current`.
 * Returns `null` when `previous` is 0 so dashboard delta lines stay hidden (docs/09 SCR-DASH).
 */
export function percentChange(current: number, previous: number): PercentChangeResult | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) {
    return null;
  }
  const diff = current - previous;
  if (diff === 0) return { percent: 0, direction: 'flat' };
  const percent = Math.round((Math.abs(diff) * 100) / Math.abs(previous));
  return {
    percent,
    direction: diff > 0 ? 'up' : 'down',
  };
}
