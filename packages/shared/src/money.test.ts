import { describe, expect, it } from 'vitest';
import { balanceAfter, formatINR, percentChange, toPaise } from './money';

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

  it('computes balanceAfter using integer paise only', () => {
    expect(balanceAfter(500000, 200000)).toBe(300000);
    expect(balanceAfter(500000, 500000)).toBe(0);
    expect(() => balanceAfter(500.5, 100)).toThrow(RangeError);
  });

  it('computes percentChange and hides delta when previous is 0', () => {
    expect(percentChange(112000, 100000)).toEqual({ percent: 12, direction: 'up' });
    expect(percentChange(92000, 100000)).toEqual({ percent: 8, direction: 'down' });
    expect(percentChange(100000, 100000)).toEqual({ percent: 0, direction: 'flat' });
    expect(percentChange(50000, 0)).toBeNull();
  });
});
