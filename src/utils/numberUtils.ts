import type { DrawConfig, WinnerRecord } from '../types';

export const MAX_RANGE_SIZE = 100_000;

export function computeDigitCount(
  startNumber: number,
  endNumber: number,
  rawStart?: string,
  rawEnd?: string
): number {
  const maxVal = Math.max(Math.abs(startNumber), Math.abs(endNumber), 0);
  const startLen = rawStart ? rawStart.trim().length : 0;
  const endLen = rawEnd ? rawEnd.trim().length : 0;
  return Math.max(2, String(maxVal).length, startLen, endLen);
}

export function formatSlotNumber(
  num: number,
  digitCount: number,
  padDigits = true
): string {
  const str = String(num);
  if (!padDigits) return str;
  return str.padStart(digitCount, '0');
}

export function splitDigits(
  num: number,
  digitCount: number,
  padDigits = true
): string[] {
  const formatted = formatSlotNumber(num, digitCount, padDigits);
  if (formatted.length >= digitCount) {
    return formatted.slice(-digitCount).split('');
  }
  return formatted.padStart(digitCount, ' ').split('');
}

export interface RangeStats {
  total: number;
  wonInRangeCount: number;
  remainingCount: number;
  wonInRangeSet: Set<number>;
  allWonSet: Set<number>;
}

export function getRangeStats(
  config: DrawConfig,
  winners: WinnerRecord[]
): RangeStats {
  const total =
    config.endNumber >= config.startNumber
      ? config.endNumber - config.startNumber + 1
      : 0;

  const allWonSet = new Set<number>();
  const wonInRangeSet = new Set<number>();

  for (const w of winners) {
    allWonSet.add(w.number);
    if (w.number >= config.startNumber && w.number <= config.endNumber) {
      wonInRangeSet.add(w.number);
    }
  }

  const wonInRangeCount = wonInRangeSet.size;
  const remainingCount = Math.max(0, total - wonInRangeCount);

  return {
    total,
    wonInRangeCount,
    remainingCount,
    wonInRangeSet,
    allWonSet,
  };
}

export function pickRandomRemainingNumber(
  startNumber: number,
  endNumber: number,
  wonSet: Set<number>
): number | null {
  if (endNumber < startNumber) return null;
  const total = endNumber - startNumber + 1;
  let wonInside = 0;
  for (const n of wonSet) {
    if (n >= startNumber && n <= endNumber) wonInside++;
  }
  const remaining = total - wonInside;
  if (remaining <= 0) return null;

  // Rejection sampling is fast when > 35% of numbers remain
  if (remaining > total * 0.35) {
    for (let attempts = 0; attempts < 500; attempts++) {
      const candidate = startNumber + Math.floor(Math.random() * total);
      if (!wonSet.has(candidate)) {
        return candidate;
      }
    }
  }

  // Exact pool scan when few numbers remain (safe up to MAX_RANGE_SIZE)
  const pool: number[] = [];
  for (let n = startNumber; n <= endNumber; n++) {
    if (!wonSet.has(n)) {
      pool.push(n);
    }
  }
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function formatThaiDateTime(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return iso;
  }
}
