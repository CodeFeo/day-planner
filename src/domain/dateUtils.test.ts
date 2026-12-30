import { describe, it, expect } from 'vitest';
import { formatLocalDate, addDays, dayOfWeekISO, mondayOfWeek, dayStartMs, isValidDateStr, formatTimeHM } from './dateUtils';

describe('dateUtils', () => {
  it('форматирует локальную дату без сдвига UTC', () => {
    const ms = new Date(2026, 11, 30, 0, 30).getTime();
    expect(formatLocalDate(ms)).toBe('2026-12-30');
    expect(dayStartMs('2026-12-30')).toBe(ms - 30 * 60 * 1000);
  });

  it('dayOfWeekISO: 1=Пн ... 7=Вс', () => {
    expect(dayOfWeekISO('2026-12-28')).toBe(1);
    expect(dayOfWeekISO('2026-12-30')).toBe(3);
    expect(dayOfWeekISO('2027-01-03')).toBe(7);
  });

  it('addDays и mondayOfWeek корректны через месяцы и новый год', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(mondayOfWeek('2026-12-30')).toBe('2026-12-28');
    expect(mondayOfWeek('2026-12-28')).toBe('2026-12-28');
  });

  it('isValidDateStr и formatTimeHM', () => {
    expect(isValidDateStr('2026-02-29')).toBe(false);
    expect(isValidDateStr('2024-02-29')).toBe(true);
    expect(isValidDateStr('30.12.2026')).toBe(false);
    expect(formatTimeHM(8, 5)).toBe('08:05');
    expect(formatTimeHM(18, 0)).toBe('18:00');
  });
});
