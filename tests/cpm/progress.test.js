import { describe, it, expect } from 'vitest';
import { computeCPM } from '../../src/lib/cpm/cpm.js';
import { snapshotBaseline, floatErosion } from '../../src/lib/cpm/baseline.js';
import { makeCalendar, dateAt, finishDate } from '../../src/lib/cpm/calendar.js';

const cal = makeCalendar({});
const START = '2026-03-02';
const d = (i) => dateAt(cal, START, i);
const fs = (activityId, lagWd = 0) => ({ activityId, type: 'FS', lagWd });
const net = (overrides = {}) =>
  [
    { id: 'A', durationWd: 3, predecessors: [] },
    { id: 'B', durationWd: 2, predecessors: [fs('A')] },
    { id: 'C', durationWd: 6, predecessors: [fs('A')] },
    { id: 'D', durationWd: 1, predecessors: [fs('B')] },
    { id: 'E', durationWd: 2, predecessors: [fs('C'), fs('D')] },
  ].map((a) => ({ ...a, name: a.id, ...(overrides[a.id] || {}) }));
const run = (activities, extra = {}) => computeCPM({ activities, calendar: cal, projectStart: START, ...extra });
const doneA = { actualStart: d(0), actualFinish: d(2), percentComplete: 100 };

describe('progress recompute at the data date', () => {
  it('in-progress activity at 50% moves its successors', () => {
    const r = run(net({ A: doneA, C: { actualStart: d(3), percentComplete: 50 } }), { dataDate: d(5) });
    expect(r.ok).toBe(true);
    expect(r.results.A).toMatchObject({ ES: 0, EF: 3, TF: null, FF: null, isCritical: false });
    expect(r.results.C).toMatchObject({ ES: 3, EF: 8, remainingWd: 3 });
    expect(r.results.B.ES).toBe(5);
    expect(r.results.E.ES).toBe(8);
    expect(r.finish).toBe(10);
  });

  it('remaining duration rounds up', () => {
    const r = run(net({ A: doneA, C: { actualStart: d(3), percentComplete: 20 } }), { dataDate: d(7) });
    expect(r.results.C).toMatchObject({ EF: 12, remainingWd: 5 });
    expect(r.finish).toBe(14);
  });

  it('a target finish anchors the backward pass and gives negative float', () => {
    const target = finishDate(cal, START, 11, 11);
    const r = run(net({ A: doneA, C: { actualStart: d(3), percentComplete: 20 } }), { dataDate: d(7), targetFinish: target });
    expect(r.anchor).toBe('target');
    expect(r.results.E).toMatchObject({ LF: 11, TF: -3, isCritical: true });
    expect(r.results.C.TF).toBe(-3);
    expect(r.warnings.some((w) => w.code === 'negative-float' && w.ids[0] === 'E')).toBe(true);
  });

  it('float erosion = baseline TF − current TF', () => {
    const base = snapshotBaseline(run(net()));
    expect(base.finish).toBe(11);
    expect(base.acts.C).toMatchObject({ ES: 3, EF: 9, TF: 0 });
    const cur = run(net({ A: doneA, C: { actualStart: d(3), percentComplete: 20 } }), {
      dataDate: d(7),
      targetFinish: base.finishDate,
    });
    const er = floatErosion(base, cur);
    expect(er.C).toBe(3);
    expect(er.B).toBe(3 - cur.results.B.TF);
    expect(er.A).toBe(null);
  });

  it('retained logic: an in-progress activity still waits for its unfinished FS predecessor', () => {
    const r = run(net({ A: doneA, D: { actualStart: d(4), percentComplete: 0 } }), { dataDate: d(4) });
    expect(r.results.B).toMatchObject({ ES: 4, EF: 6 });
    expect(r.results.D).toMatchObject({ ES: 4, EF: 7 });
    expect(r.warnings.some((w) => w.code === 'out-of-sequence')).toBe(true);
  });

  it('a data date before the project start changes nothing', () => {
    const plain = run(net());
    const early = run(net(), { dataDate: '2026-02-20' });
    for (const id of 'ABCDE') expect(early.results[id]).toEqual(plain.results[id]);
  });

  it('a data date after everything finished does not crash', () => {
    const all = net({
      A: doneA,
      B: { actualStart: d(3), actualFinish: d(4) },
      C: { actualStart: d(3), actualFinish: d(8) },
      D: { actualStart: d(5), actualFinish: d(5) },
      E: { actualStart: d(9), actualFinish: d(10) },
    });
    const r = run(all, { dataDate: d(30) });
    expect(r.ok).toBe(true);
    expect(r.finish).toBe(11);
    for (const id of 'ABCDE') expect(r.results[id].TF).toBe(null);
  });
});
