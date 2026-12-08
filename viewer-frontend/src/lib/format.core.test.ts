// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { formatDate, formatExpiry } from './format';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatExpiry', () => {
  const now = 1_750_000_000_000;

  it('formats days and hours with calm tone when >= 4 hours remain', () => {
    expect(formatExpiry(now + 1 * DAY + 14 * HOUR, now)).toEqual({
      label: 'Vence en 1d 14h',
      tone: 'calm',
    });
  });

  it('formats hours and padded minutes with warning tone when < 4 hours remain', () => {
    expect(formatExpiry(now + 3 * HOUR + 5 * MINUTE, now)).toEqual({
      label: 'Vence en 3h 05m',
      tone: 'warning',
    });
  });

  it('formats minutes only when < 1 hour remains', () => {
    expect(formatExpiry(now + 42 * MINUTE, now)).toEqual({
      label: 'Vence en 42m',
      tone: 'warning',
    });
  });

  it('returns Vencido when expiresAt <= now', () => {
    expect(formatExpiry(now, now)).toEqual({ label: 'Vencido', tone: 'expired' });
    expect(formatExpiry(now - 5000, now)).toEqual({ label: 'Vencido', tone: 'expired' });
  });
});

describe('formatDate', () => {
  it('renders a non-empty Spanish short readable date', () => {
    const formatted = formatDate(1_750_000_000_000);
    expect(formatted.length).toBeGreaterThan(4);
    expect(formatted).toContain('2025');
  });
});
