import { describe, it, expect } from 'vitest';
import {
  makeCalendar,
  isWorkDay,
  nextWorkDay,
  indexOf,
  dateAt,
  startDate,
  finishDate,
  countWorkDays,
} from '../../src/lib/cpm/calendar.js';

const START = '2026-03-02'; // Monday
const monSat = makeCalendar({});
const monFri = makeCalendar({ workDays: [1, 2, 3, 4, 5] });

describe('calendar', () => {
  it('index 0 is the project start date', () => {
    expect(dateAt(monSat, START, 0)).toBe('2026-03-02');
  });

  it('Mon–Sat skips Sunday', () => {
    expect(dateAt(monSat, START, 5)).toBe('2026-03-07');
    expect(dateAt(monSat, START, 6)).toBe('2026-03-09');
  });

  it('skips holidays', () => {
    const cal = makeCalendar({ holidays: ['2026-03-10'] });
    expect(isWorkDay(cal, '2026-03-10')).toBe(false);
    expect(dateAt(cal, START, 7)).toBe('2026-03-11');
  });

  it('3-day activity from Saturday across a Sunday and a holiday finishes on Wednesday', () => {
    const cal = makeCalendar({ holidays: ['2026-03-10'] });
    const ES = indexOf(cal, START, '2026-03-07');
    expect(ES).toBe(5);
    expect(startDate(cal, START, ES)).toBe('2026-03-07');
    expect(finishDate(cal, START, ES + 3, 3)).toBe('2026-03-11');
  });

  it('milestone finish date is the date at its EF index', () => {
    expect(finishDate(monSat, START, 3, 0)).toBe(dateAt(monSat, START, 3));
  });

  it('Mon–Fri skips Saturday and Sunday', () => {
    expect(dateAt(monFri, START, 5)).toBe('2026-03-09');
  });

  it('indexOf round-trips with dateAt', () => {
    for (let i = 0; i <= 400; i++) {
      expect(indexOf(monSat, START, dateAt(monSat, START, i))).toBe(i);
    }
  });

  it('dates before the start give negative indexes', () => {
    expect(indexOf(monSat, START, '2026-02-28')).toBe(-1);
  });

  it('a start on a Sunday snaps forward to Monday', () => {
    const sun = '2026-03-08';
    expect(nextWorkDay(monSat, sun)).toBe('2026-03-09');
    expect(dateAt(monSat, sun, 0)).toBe('2026-03-09');
    expect(indexOf(monSat, sun, sun)).toBe(0);
  });

  it('counts working days inclusively', () => {
    expect(countWorkDays(monFri, '2026-03-02', '2026-03-13')).toBe(10);
    expect(countWorkDays(monSat, '2026-03-02', '2026-03-02')).toBe(1);
  });
});
