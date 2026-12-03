// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseMspdi } from '../../src/lib/msproject/mspdi.js';
import { parseDuration, durationToWd, lagToWd, isElapsedFormat, isPercentFormat } from '../../src/lib/msproject/units.js';

export const SAMPLE = readFileSync('tests/msproject/fixtures/sample-template.xml', 'utf8');

describe('units', () => {
  it('parses ISO time spans to minutes', () => {
    expect(parseDuration('PT16H0M0S')).toBe(960);
    expect(parseDuration('PT0H30M0S')).toBe(30);
    expect(parseDuration('P1DT2H')).toBe(1560);
    expect(parseDuration('nonsense')).toBe(null);
  });
  it('rounds durations up and lags to the nearest day', () => {
    expect(durationToWd(960, 480)).toMatchObject({ wd: 2, rounded: false });
    expect(durationToWd(720, 480)).toMatchObject({ wd: 2, rounded: true });
    expect(lagToWd(4800, 480)).toMatchObject({ wd: 1, rounded: false });
    expect(lagToWd(2400, 480)).toMatchObject({ wd: 1, rounded: true });
    expect(lagToWd(-4800, 480)).toMatchObject({ wd: -1, rounded: false });
    expect(lagToWd(-2400, 480).wd).toBe(-1);
  });
  it('counts elapsed time as 24 h a day', () => {
    expect(durationToWd(4320, 480, true)).toMatchObject({ wd: 3, rounded: false });
    expect(lagToWd(14400, 480, true).wd).toBe(1);
  });
  it('knows elapsed and percent format codes, including estimated forms', () => {
    expect([4, 6, 8, 10, 12, 20, 40].every(isElapsedFormat)).toBe(true);
    expect([3, 5, 7, 9, 11, 39].some(isElapsedFormat)).toBe(false);
    expect(isPercentFormat(19)).toBe(true);
  });
});

describe('parseMspdi on the sample template', () => {
  const r = parseMspdi(SAMPLE);
  const task = (uid) => r.tasks.find((t) => t.uid === uid);
  it('reads the project header', () => {
    expect(r.ok).toBe(true);
    expect(r.project).toMatchObject({ title: 'Retrofit pieces', startDate: '2026-01-05', minutesPerDay: 480, scheduleFromStart: true });
  });
  it('reads every task with its fields', () => {
    expect(r.tasks).toHaveLength(18);
    expect(task(1)).toMatchObject({ name: 'Column jacketing', summary: true, outlineLevel: 1 });
    expect(task(3)).toMatchObject({ durationMin: 960, durationFormat: 7, ext: { 188743731: 'Mason' } });
    expect(task(8)).toMatchObject({ durationMin: 4320, durationFormat: 8, constraintType: 7, constraintDate: '2026-01-23' });
    expect(task(9)).toMatchObject({ milestone: true, durationMin: 0 });
    expect(task(12)).toMatchObject({ manual: true });
    expect(task(13)).toMatchObject({ percentComplete: 50, constraintType: 2 });
    expect(task(14)).toMatchObject({ active: false });
  });
  it('reads links of all four types with lags, leads and cross-project flags', () => {
    expect(task(4).links[0]).toMatchObject({ predUid: 3, type: 'FS', lagTenths: 0 });
    expect(task(5).links[0]).toMatchObject({ predUid: 4, type: 'SS', lagTenths: 4800 });
    expect(task(6).links[0]).toMatchObject({ predUid: 5, type: 'FF', lagTenths: 2400, lagFormat: 5 });
    expect(task(7).links[0]).toMatchObject({ type: 'FS', lagTenths: -4800 });
    expect(task(12).links[0]).toMatchObject({ predUid: 11, type: 'SF' });
    expect(task(13).links[1]).toMatchObject({ predUid: 900, crossProject: true });
  });
  it('reads custom field definitions and the calendar', () => {
    expect(r.customFields).toEqual([{ fieldId: '188743731', fieldName: 'Text1', alias: 'Trade' }]);
    expect(r.calendars[0].weekDays.filter((w) => w.working).map((w) => w.dayType)).toEqual([2, 3, 4, 5, 6]);
    expect(r.calendars[0].exceptions[0]).toMatchObject({ from: '2026-01-09', working: false });
  });
  it('works without the namespace and with a byte-order mark', () => {
    const plain = '﻿' + SAMPLE.replace(' xmlns="http://schemas.microsoft.com/project/2007"', '').replace(/\n/g, '\r\n');
    expect(parseMspdi(plain).tasks).toHaveLength(18);
  });
});

describe('parseMspdi refuses bad files with a clear error', () => {
  const msg = (t) => parseMspdi(t).issues[0].message;
  it('malformed XML', () => expect(msg('<Project><Tasks>')).toMatch(/not valid XML/));
  it('XML that is not MS Project', () => expect(msg('<?xml version="1.0"?><svg/>')).toMatch(/not an MS Project file/));
  it('no tasks', () => expect(msg('<Project><Tasks></Tasks></Project>')).toMatch(/no tasks/));
  it('empty text', () => expect(parseMspdi('').ok).toBe(false));
});
