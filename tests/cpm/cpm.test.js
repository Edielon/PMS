import { describe, it, expect } from 'vitest';
import { computeCPM } from '../../src/lib/cpm/cpm.js';
import { topoSort } from '../../src/lib/cpm/network.js';
import { makeCalendar, dateAt } from '../../src/lib/cpm/calendar.js';

const cal = makeCalendar({});
const START = '2026-03-02';
const fs = (activityId, lagWd = 0) => ({ activityId, type: 'FS', lagWd });
const ss = (activityId, lagWd = 0) => ({ activityId, type: 'SS', lagWd });
const act = (id, durationWd, predecessors = []) => ({ id, name: id, durationWd, predecessors });
const run = (activities, extra = {}) => computeCPM({ activities, calendar: cal, projectStart: START, ...extra });

export const NETWORK_1 = [
  act('A', 3),
  act('B', 2, [fs('A')]),
  act('C', 6, [fs('A')]),
  act('D', 1, [fs('B')]),
  act('E', 2, [fs('C'), fs('D')]),
];

describe('computeCPM — network 1 (main brief §11.1)', () => {
  const r = run(NETWORK_1);
  const expected = {
    A: [0, 3, 0, 3, 0, 0, true],
    B: [3, 5, 6, 8, 3, 0, false],
    C: [3, 9, 3, 9, 0, 0, true],
    D: [5, 6, 8, 9, 3, 3, false],
    E: [9, 11, 9, 11, 0, 0, true],
  };
  for (const [id, [ES, EF, LS, LF, TF, FF, crit]] of Object.entries(expected)) {
    it(`${id}: ES ${ES} EF ${EF} LS ${LS} LF ${LF} TF ${TF} FF ${FF}`, () => {
      expect(r.results[id]).toMatchObject({ ES, EF, LS, LF, TF, FF, isCritical: crit });
    });
  }
  it('project finish is 11 and the critical path is A → C → E', () => {
    expect(r.ok).toBe(true);
    expect(r.finish).toBe(11);
    expect(r.anchor).toBe('computed');
    expect(r.criticalPath).toEqual(['A', 'C', 'E']);
  });
  it('converts indexes to dates', () => {
    expect(r.results.A.esDate).toBe('2026-03-02');
    expect(r.results.A.efDate).toBe('2026-03-04');
    expect(r.results.E.efDate).toBe(dateAt(cal, START, 10));
    expect(r.finishDate).toBe(dateAt(cal, START, 10));
  });
});

describe('computeCPM — link types and lags', () => {
  it('FS + lag: strip forms 7 working days after the pour', () => {
    const r = run([act('pour', 3), act('strip', 1, [fs('pour', 7)])]);
    expect(r.results.strip.ES).toBe(10);
    expect(r.finish).toBe(11);
  });
  it('SS + lag: plastering starts 2 days after blockwork starts', () => {
    const r = run([act('block', 10), act('plaster', 8, [ss('block', 2)])]);
    expect(r.results.plaster).toMatchObject({ ES: 2, EF: 10, FF: 0 });
    expect(r.results.block.TF).toBe(0);
    expect(r.finish).toBe(10);
  });
  it('SS successor bounds the predecessor late start, not late finish', () => {
    const r = run([act('a', 4), act('b', 2, [ss('a', 1)]), act('c', 10)]);
    // a: LS = LS(b) - 1 = 8 - 1 = 7, LF = 11 ... bounded also by project finish 10
    expect(r.results.b).toMatchObject({ ES: 1, EF: 3, LS: 8, LF: 10 });
    expect(r.results.a).toMatchObject({ LS: 6, LF: 10, TF: 6 });
  });
  it('a 0-day milestone sits at its predecessor finish', () => {
    const r = run([act('A', 3), act('M', 0, [fs('A')])]);
    expect(r.results.M).toMatchObject({ ES: 3, EF: 3 });
    // finish-milestone dating (review I6): on A's finish day, as MS Project shows it
    expect(r.results.M.esDate).toBe(dateAt(cal, START, 2));
    expect(r.results.M.efDate).toBe(dateAt(cal, START, 2));
  });
});

describe('computeCPM — bad networks', () => {
  it('a cycle stops the run and names the loop', () => {
    const r = run([act('A', 1, [fs('B')]), act('B', 1, [fs('A')])]);
    expect(r.ok).toBe(false);
    expect(r.results).toEqual({});
    const e = r.errors.find((x) => x.code === 'cycle');
    expect(e).toBeTruthy();
    expect(e.message).toMatch(/A → B → A|B → A → B/);
  });
  it('topoSort returns the loop path', () => {
    const t = topoSort([act('A', 1, [fs('C')]), act('B', 1, [fs('A')]), act('C', 1, [fs('B')])]);
    expect(t.order).toEqual([]);
    expect(t.cycle.length).toBe(4);
    expect(t.cycle[0]).toBe(t.cycle[3]);
  });
  it('an empty project gives finish 0 and no errors', () => {
    const r = run([]);
    expect(r).toMatchObject({ ok: true, finish: 0, results: {}, errors: [] });
  });
});

describe('computeCPM — near-critical', () => {
  it('flags 0 < TF <= threshold', () => {
    const r = run(NETWORK_1, { nearCriticalWd: 5 });
    expect(r.results.B.isNearCritical).toBe(true);
    expect(r.results.C.isNearCritical).toBe(false);
    expect(run(NETWORK_1, { nearCriticalWd: 2 }).results.B.isNearCritical).toBe(false);
  });
});
