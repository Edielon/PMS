import { describe, it, expect } from 'vitest';
import { computeCPM } from '../../src/lib/cpm/cpm.js';
import { runChecks } from '../../src/lib/cpm/checks.js';
import { makeCalendar, dateAt } from '../../src/lib/cpm/calendar.js';

const cal = makeCalendar({});
const START = '2026-03-02';
const d = (i) => dateAt(cal, START, i);
const L = (activityId, type, lagWd = 0) => ({ activityId, type, lagWd });
const act = (id, durationWd, predecessors = [], extra = {}) => ({ id, durationWd, predecessors, ...extra });
const run = (activities, opts = {}) => computeCPM({ activities, calendar: cal, projectStart: START, ...opts });
const codes = (r) => [...r.errors, ...r.warnings].map((x) => x.code);

describe('FF links', () => {
  // A 5d; B 3d with FF+0 from A: finish(B) >= finish(A) -> B.ES = 5 - 3 = 2.
  const r = run([act('A', 5), act('B', 3, [L('A', 'FF')])]);
  it('forward: ES(j) = EF(i) + L - dur(j)', () => {
    expect(r.ok).toBe(true);
    expect(r.results.B).toMatchObject({ ES: 2, EF: 5 });
  });
  it('backward: LF(i) = LF(j) - L; both critical', () => {
    expect(r.results.A).toMatchObject({ LS: 0, LF: 5, TF: 0, FF: 0 });
    expect(r.results.B).toMatchObject({ LS: 2, LF: 5, TF: 0 });
  });
  it('FF lag 2 extends the finish', () => {
    const q = run([act('A', 5), act('B', 3, [L('A', 'FF', 2)])]);
    expect(q.results.B).toMatchObject({ ES: 4, EF: 7 });
    expect(q.finish).toBe(7);
  });
});

describe('SF links', () => {
  // C 6d sets the finish. A 4d starts at 0; B 2d SF+3 from A: finish(B) >= start(A)+3 -> ES >= 1.
  const r = run([act('A', 4), act('B', 2, [L('A', 'SF', 3)]), act('C', 6)]);
  it('forward: ES(j) = ES(i) + L - dur(j)', () => {
    expect(r.results.B).toMatchObject({ ES: 1, EF: 3 });
  });
  it('backward: LF(i) = LF(j) - L + dur(i)', () => {
    // B.LF = 6 -> A.LF <= 6 - 3 + 4 = 7, capped at 6.
    expect(r.results.B).toMatchObject({ LF: 6, TF: 3 });
    expect(r.results.A).toMatchObject({ LF: 6, TF: 2 });
  });
  it('a negative candidate is clamped at the project start', () => {
    expect(run([act('A', 4), act('B', 2, [L('A', 'SF')])]).results.B.ES).toBe(0);
  });
});

describe('leads (negative lags)', () => {
  it('FS-2: B starts two days before A finishes', () => {
    const r = run([act('A', 5), act('B', 3, [L('A', 'FS', -2)])]);
    expect(r.results.B).toMatchObject({ ES: 3, EF: 6, TF: 0 });
    expect(r.results.A).toMatchObject({ LF: 5, TF: 0 });
  });
  it('warns when a lead is longer than the predecessor', () => {
    const w = runChecks([act('A', 2), act('B', 3, [L('A', 'FS', -3)])]);
    expect(w.errors).toEqual([]);
    expect(w.warnings.map((x) => x.code)).toContain('large-lead');
  });
});

describe('mixed network of all four link types', () => {
  const r = run([
    act('A', 4),
    act('B', 3, [L('A', 'SS', 1)]), // ES 1, EF 4
    act('C', 2, [L('B', 'FF', 1)]), // EF >= 5 -> ES 3
    act('D', 2, [L('C', 'SF', 1)]), // EF >= 4 -> ES 2
    act('E', 1, [L('C', 'FS'), L('D', 'FS')]), // ES 5
  ]);
  it('computes every activity', () => {
    expect(r.ok).toBe(true);
    expect(r.results.B).toMatchObject({ ES: 1, EF: 4 });
    expect(r.results.C).toMatchObject({ ES: 3, EF: 5 });
    expect(r.results.D).toMatchObject({ ES: 2, EF: 4, TF: 1 });
    expect(r.results.E).toMatchObject({ ES: 5, EF: 6, TF: 0 });
    expect(r.finish).toBe(6);
  });
  it('detects a loop through FF and SF links', () => {
    const q = run([act('A', 2, [L('B', 'SF')]), act('B', 2, [L('A', 'FF')])]);
    expect(q.ok).toBe(false);
    expect(codes(q)).toContain('cycle');
  });
});

describe('date constraints', () => {
  const base = (c, durB = 3) => run([act('A', 5), act('B', durB, [L('A', 'FS')], { constraint: c }), act('Z', 12)]);
  it('SNET: ES >= d', () => expect(base({ type: 'SNET', date: d(7) }).results.B).toMatchObject({ ES: 7, EF: 10 }));
  it('FNET: ES >= d + 1 - dur', () => expect(base({ type: 'FNET', date: d(9) }).results.B).toMatchObject({ ES: 7, EF: 10 }));
  it('SNLT: LS <= d (late start pulled in)', () => expect(base({ type: 'SNLT', date: d(6) }).results.B).toMatchObject({ LS: 6, LF: 9, TF: 1 }));
  it('FNLT: LF <= d + 1', () => expect(base({ type: 'FNLT', date: d(7) }).results.B).toMatchObject({ LF: 8, TF: 0 }));
  it('MSO: start held on and no later than d', () => expect(base({ type: 'MSO', date: d(7) }).results.B).toMatchObject({ ES: 7, LS: 7, TF: 0 }));
  it('MFO: finish held on and no later than d', () => expect(base({ type: 'MFO', date: d(9) }).results.B).toMatchObject({ ES: 7, EF: 10, LF: 10, TF: 0 }));
  it('a "no later than" date before the logic gives negative float and a conflict warning', () => {
    const r = base({ type: 'FNLT', date: d(4) });
    expect(r.results.B.TF).toBe(-3);
    expect(r.results.A.TF).toBe(-3);
    expect(codes(r)).toContain('constraint-conflict');
  });
  it('ALAP is reported, not applied', () => {
    const r = base({ type: 'ALAP', date: null });
    expect(r.results.B.ES).toBe(5);
    expect(codes(r)).toContain('alap-not-applied');
  });
  it('an unknown constraint or bad date is an error', () => {
    expect(codes(base({ type: 'XX', date: d(1) }))).toContain('bad-constraint');
    expect(codes(base({ type: 'SNET', date: 'soon' }))).toContain('bad-constraint');
  });
  it('startNoEarlierThan still works as SNET', () => {
    expect(run([act('A', 2, [], { startNoEarlierThan: d(4) })]).results.A.ES).toBe(4);
  });
  it('a started activity ignores start constraints but keeps finish constraints', () => {
    const acts = [
      act('A', 10, [], { actualStart: d(0), percentComplete: 50, constraint: { type: 'SNLT', date: d(0) } }),
      act('B', 10, [], { actualStart: d(0), percentComplete: 50, constraint: { type: 'FNLT', date: d(7) } }),
      act('Z', 15), // not started: ES 5 (data date), EF 20
    ];
    const r = run(acts, { dataDate: d(5) });
    expect(r.results.A.LF).toBe(20);
    expect(r.results.B.LF).toBe(8);
  });
});

describe('checks with the new link types', () => {
  it('FF and SF are supported; unknown codes are not', () => {
    expect(runChecks([act('A', 1), act('B', 1, [L('A', 'FF')]), act('C', 1, [L('B', 'SF')])]).errors).toEqual([]);
    expect(runChecks([act('A', 1), act('B', 1, [L('A', 'XX')])]).errors.map((e) => e.code)).toContain('unsupported-link');
  });
  it('large-lag uses the size of a lead too', () => {
    expect(runChecks([act('A', 20), act('B', 1, [L('A', 'FS', -12)])]).warnings.map((w) => w.code)).toContain('large-lag');
  });
});
