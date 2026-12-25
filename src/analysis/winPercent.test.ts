import { describe, expect, it } from 'vitest';
import { formatScore, scoreToCp, winPercent, winPercentFromCp } from './winPercent';

describe('winPercentFromCp', () => {
  it('is 50% at equality and symmetric', () => {
    expect(winPercentFromCp(0)).toBeCloseTo(50, 10);
    expect(winPercentFromCp(300) + winPercentFromCp(-300)).toBeCloseTo(100, 10);
  });

  it('matches Lichess reference values', () => {
    // 50 + 50 * (2 / (1 + e^(-0.00368208 * cp)) - 1)
    expect(winPercentFromCp(100)).toBeCloseTo(59.1, 1);
    expect(winPercentFromCp(300)).toBeCloseTo(75.1, 1);
    expect(winPercentFromCp(-500)).toBeCloseTo(13.7, 1);
  });

  it('clamps at ±1000 cp', () => {
    expect(winPercentFromCp(5000)).toBeCloseTo(winPercentFromCp(1000), 10);
    expect(winPercentFromCp(1000)).toBeLessThan(100);
  });
});

describe('mate scores', () => {
  it('map to near-certain wins and rank faster mates higher', () => {
    expect(scoreToCp({ type: 'mate', value: 2 })).toBeGreaterThan(scoreToCp({ type: 'mate', value: 5 }));
    expect(winPercent({ type: 'mate', value: 3 })).toBeGreaterThan(97);
    expect(winPercent({ type: 'mate', value: -3 })).toBeLessThan(3);
  });
});

describe('formatScore', () => {
  it('formats cp and mate', () => {
    expect(formatScore({ type: 'cp', value: 125 })).toBe('+1.25');
    expect(formatScore({ type: 'cp', value: -40 })).toBe('−0.40');
    expect(formatScore({ type: 'cp', value: 0 })).toBe('0.00');
    expect(formatScore({ type: 'mate', value: 3 })).toBe('M3');
    expect(formatScore({ type: 'mate', value: -2 })).toBe('-M2');
  });
});
