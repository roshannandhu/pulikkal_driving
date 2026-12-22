import { describe, expect, it } from 'vitest';
import {
  balanceAfter,
  balanceAfterNotBelowZero,
  exceedsPaise,
  extraClassesSummary,
  formatINR,
  paiseToWholeRupees,
  percentChange,
  pricePerLitrePaise,
  sumPaise,
  toPaise,
  feeAfterDiscount,
  feeBeforeDiscount,
} from './money';

describe('extra classes (BR-CLS-11, D-073)', () => {
  it('works out the fee added, the new balance and the new total of classes', () => {
    expect(
      extraClassesSummary({ count: 2, feePerClassPaise: 50000, balancePaise: 550000, totalClasses: 25 }),
    ).toEqual({ addedFeePaise: 100000, newBalancePaise: 650000, newTotalClasses: 27 });
    expect(
      extraClassesSummary({ count: 1, feePerClassPaise: 0, balancePaise: 0, totalClasses: 25 }),
    ).toEqual({ addedFeePaise: 0, newBalancePaise: 0, newTotalClasses: 26 });
  });

  it('refuses amounts that are not whole paise', () => {
    expect(() =>
      extraClassesSummary({ count: 2, feePerClassPaise: 500.5, balancePaise: 0, totalClasses: 25 }),
    ).toThrow(RangeError);
  });
});

describe('money helpers', () => {
  it('converts rupee strings to exact integer paise without floating-point errors', () => {
    expect(toPaise('0')).toBe(0);
    expect(toPaise('1')).toBe(100);
    expect(toPaise('5000')).toBe(500000);
    expect(toPaise('5,000')).toBe(500000);
    expect(toPaise('₹ 10,00,000')).toBe(100000000);
    expect(toPaise('5000.5')).toBe(500050);
    expect(toPaise('5000.50')).toBe(500050);
    expect(toPaise('19.99')).toBe(1999);
    expect(toPaise('0.01')).toBe(1);
    expect(toPaise('1523.45')).toBe(152345);
    expect(toPaise('000250.05')).toBe(25005);
  });

  it('rejects invalid rupee inputs', () => {
    expect(toPaise('')).toBeNull();
    expect(toPaise('   ')).toBeNull();
    expect(toPaise('-100')).toBeNull();
    expect(toPaise('10.123')).toBeNull();
    expect(toPaise('abc')).toBeNull();
    expect(toPaise('10.')).toBeNull();
    expect(toPaise('.50')).toBeNull();
    expect(toPaise('9999999999999999')).toBeNull();
  });

  it('T-WA-18 formats paise with Indian grouping and conditional decimals', () => {
    expect(formatINR(500000)).toBe('₹5,000');
    expect(formatINR(500050)).toBe('₹5,000.50');
    expect(formatINR(0)).toBe('₹0');
    expect(formatINR(5)).toBe('₹0.05');
    expect(formatINR(12500000)).toBe('₹1,25,000');
    expect(formatINR(100000000)).toBe('₹10,00,000');
    expect(formatINR(-1100000)).toBe('-₹11,000');
    expect(formatINR(152345)).toBe('₹1,523.45');
    expect(formatINR(500000, { showSymbol: false })).toBe('5,000');
  });

  it('throws on non-integer paise', () => {
    expect(() => formatINR(12.5)).toThrow(RangeError);
    expect(() => formatINR(Number.NaN)).toThrow(RangeError);
    expect(() => formatINR(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('computes sumPaise using safe integers only', () => {
    expect(sumPaise([])).toBe(0);
    expect(sumPaise([50000, 150000, 25000])).toBe(225000);
    expect(() => sumPaise([100, 20.5])).toThrow(RangeError);
  });

  it('computes balanceAfter using integer paise only', () => {
    expect(balanceAfter(500000, 200000)).toBe(300000);
    expect(balanceAfter(500000, 500000)).toBe(0);
    expect(() => balanceAfter(500.5, 100)).toThrow(RangeError);
  });

  it('computes balanceAfterNotBelowZero as the balance left after an amount', () => {
    expect(balanceAfterNotBelowZero(500000, 200000)).toBe(300000);
    expect(balanceAfterNotBelowZero(500000, 500000)).toBe(0);
    expect(balanceAfterNotBelowZero(500000, 0)).toBe(500000);
  });

  it('computes balanceAfterNotBelowZero with a floor of zero', () => {
    expect(balanceAfterNotBelowZero(500000, 600000)).toBe(0);
    expect(balanceAfterNotBelowZero(0, 100)).toBe(0);
  });

  it('refuses non-integer paise in balanceAfterNotBelowZero', () => {
    expect(() => balanceAfterNotBelowZero(500.5, 100)).toThrow(RangeError);
    expect(() => balanceAfterNotBelowZero(500000, 100.5)).toThrow(RangeError);
  });

  it('says an amount is over a limit only when it is above the limit', () => {
    expect(exceedsPaise(600000, 500000)).toBe(true);
    expect(exceedsPaise(500000, 500000)).toBe(false);
    expect(exceedsPaise(400000, 500000)).toBe(false);
  });

  it('refuses non-integer paise in exceedsPaise', () => {
    expect(() => exceedsPaise(500000.5, 500000)).toThrow(RangeError);
    expect(() => exceedsPaise(500000, 500000.5)).toThrow(RangeError);
  });

  it('computes percentChange and hides delta when previous is 0', () => {
    expect(percentChange(112000, 100000)).toEqual({ percent: 12, direction: 'up' });
    expect(percentChange(92000, 100000)).toEqual({ percent: 8, direction: 'down' });
    expect(percentChange(100000, 100000)).toEqual({ percent: 0, direction: 'flat' });
    expect(percentChange(50000, 0)).toBeNull();
  });

  it('gives the price of one litre in whole paise, and nothing without litres', () => {
    // ₹1,000.00 for 20.000 litres (stored as 20000 thousandths) is ₹50.00 a litre.
    expect(pricePerLitrePaise(100000, 20000)).toBe(5000);
    // ₹100.00 for 3.333 litres rounds to whole paise.
    expect(pricePerLitrePaise(10000, 3333)).toBe(3000);
    expect(pricePerLitrePaise(10000, 0)).toBeNull();
    expect(() => pricePerLitrePaise(10.5, 1000)).toThrow(RangeError);
  });

  it('gives whole rupees for a chart bar, rounded', () => {
    expect(paiseToWholeRupees(500000)).toBe(5000);
    expect(paiseToWholeRupees(500050)).toBe(5001);
    expect(() => paiseToWholeRupees(1.5)).toThrow(RangeError);
  });

  it('gives the fee to pay after a discount, and the fee before it (BR-FEE-18)', () => {
    expect(feeAfterDiscount(950000, 50000)).toBe(900000);
    expect(feeAfterDiscount(950000, 0)).toBe(950000);
    expect(feeBeforeDiscount(900000, 50000)).toBe(950000);
    expect(feeBeforeDiscount(feeAfterDiscount(1000000, 100000), 100000)).toBe(1000000);
    // A discount above the fee is left for the caller to refuse with exceedsPaise.
    expect(feeAfterDiscount(100000, 150000)).toBe(-50000);
    expect(exceedsPaise(150000, 100000)).toBe(true);
    expect(() => feeAfterDiscount(950000.5, 100)).toThrow(RangeError);
    expect(() => feeBeforeDiscount(900000, 0.5)).toThrow(RangeError);
  });
});
