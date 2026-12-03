import { describe, it, expect } from 'vitest';
import { runChecks } from '../../src/lib/cpm/checks.js';
import { computeCPM } from '../../src/lib/cpm/cpm.js';
import { makeCalendar } from '../../src/lib/cpm/calendar.js';

const cal = makeCalendar({});
const START = '2026-03-02';
const fs = (activityId, lagWd = 0) => ({ activityId, type: 'FS', lagWd });
const act = (id, durationWd, predecessors = [], extra = {}) => ({ id, name: `Act ${id}`, durationWd, predecessors, ...extra });
const chain = (...more) => [act('A', 2), act('B', 2, [fs('A')]), ...more];
const codes = (issues) => issues.map((i) => i.code);
const find = (r, code) => [...r.errors, ...r.warnings].find((i) => i.code === code);

describe('errors (block CPM)', () => {
  it('missing-link names the activity that holds the link', () => {
    const r = runChecks(chain(act('C', 1, [fs('B'), fs('GONE')])));
    const e = find(r, 'missing-link');
    expect(e.severity).toBe('error');
    expect(e.ids).toEqual(['C']);
    expect(e.message).toMatch(/Act C links to an activity that no longer exists/);
  });
  it('unsupported-link for unknown link codes (FF and SF are supported since the templates design)', () => {
    const r = runChecks(chain(act('C', 1, [{ activityId: 'B', type: 'XX', lagWd: 0 }])));
    expect(find(r, 'unsupported-link')).toMatchObject({ severity: 'error', ids: ['C'] });
    expect(find(r, 'unsupported-link').message).toMatch(/Use FS, SS, FF or SF/);
  });
  it('negative-value for duration and lag', () => {
    expect(find(runChecks(chain(act('C', -1, [fs('B')]))), 'negative-value')).toMatchObject({ severity: 'error', ids: ['C'] });
    expect(find(runChecks(chain(act('C', 1, [fs('B', 1.5)]))), 'negative-value')).toMatchObject({ severity: 'error', ids: ['C'] });
  });
  it('an error makes computeCPM fail; a warning does not', () => {
    const bad = computeCPM({ activities: chain(act('C', 1, [fs('GONE')])), calendar: cal, projectStart: START });
    expect(bad.ok).toBe(false);
    expect(bad.results).toEqual({});
    const warn = computeCPM({ activities: chain(act('C', 1, [fs('B', 20)])), calendar: cal, projectStart: START });
    expect(warn.ok).toBe(true);
    expect(codes(warn.warnings)).toContain('large-lag');
  });
});

describe('warnings', () => {
  it('a clean chain has no issues', () => {
    expect(runChecks(chain())).toEqual({ errors: [], warnings: [] });
  });
  it('open-start: a second activity with no predecessor', () => {
    const r = runChecks(chain(act('X', 1), act('Y', 1, [fs('B'), fs('X')])));
    expect(find(r, 'open-start')).toMatchObject({ severity: 'warning', ids: ['X'] });
    expect(find(r, 'open-start').message).toMatch(/Act X has no predecessor/);
  });
  it('open-end: a second activity with no successor', () => {
    const r = runChecks(chain(act('Z', 1, [fs('A')])));
    expect(find(r, 'open-end')).toMatchObject({ ids: ['B'] });
    expect(find(r, 'open-end').message).toMatch(/has no successor/);
  });
  it('large-lag over the threshold (default 10, configurable)', () => {
    const acts = chain(act('C', 1, [fs('B', 11)]));
    expect(find(runChecks(acts), 'large-lag')).toMatchObject({ ids: ['B', 'C'] });
    expect(find(runChecks(acts), 'large-lag').message).toMatch(/Long lag on Act B → Act C/);
    expect(find(runChecks(acts, { largeLagWd: 12 }), 'large-lag')).toBeUndefined();
    expect(find(runChecks(chain(act('C', 1, [fs('B', 10)]))), 'large-lag')).toBeUndefined();
  });
  it('duration-range for generated activities outside 0.6x–1.5x of the rate', () => {
    // q 96, rate 8, crews 2 -> nominal 6; allowed [ceil(96/24)=4, ceil(96/9.6)=10]
    const g = { quantity: 96, rateUsed: 8, crewsUsed: 2 };
    expect(find(runChecks(chain(act('C', 6, [fs('B')], g))), 'duration-range')).toBeUndefined();
    expect(find(runChecks(chain(act('C', 10, [fs('B')], g))), 'duration-range')).toBeUndefined();
    expect(find(runChecks(chain(act('C', 11, [fs('B')], g))), 'duration-range')).toMatchObject({ ids: ['C'] });
    expect(find(runChecks(chain(act('C', 3, [fs('B')], g))), 'duration-range').message).toMatch(/much longer\/shorter than usual/);
  });
  it('out-of-sequence: successor started before its FS predecessor finished', () => {
    const acts = [
      act('A', 5, [], { actualStart: '2026-03-02' }),
      act('B', 2, [fs('A')], { actualStart: '2026-03-04' }),
    ];
    expect(find(runChecks(acts), 'out-of-sequence')).toMatchObject({ ids: ['A', 'B'] });
    expect(find(runChecks(acts), 'out-of-sequence').message).toMatch(/Act B started before Act A finished/);
    acts[0].actualFinish = '2026-03-03';
    expect(find(runChecks(acts), 'out-of-sequence')).toBeUndefined();
  });
});

describe('post-CPM warnings', () => {
  const cpm = {
    A: { ES: 0, EF: 2, LS: 0, LF: 2, TF: 0, lsDate: '2026-03-02' },
    B: { ES: 2, EF: 4, LS: 5, LF: 7, TF: -3, lsDate: '2026-03-07' },
  };
  it('material-after-ls when the required date is after the late start', () => {
    const r = runChecks(chain(), { cpm, materials: [{ id: 'PR-1', item: 'Epoxy', act: 'B', required: '2026-03-09' }] });
    expect(find(r, 'material-after-ls')).toMatchObject({ ids: ['B'] });
    expect(find(r, 'material-after-ls').message).toMatch(/Material for Act B is planned to arrive after Act B's latest allowable start/);
    const ok = runChecks(chain(), { cpm, materials: [{ id: 'PR-1', item: 'Epoxy', act: 'B', required: '2026-03-07' }] });
    expect(find(ok, 'material-after-ls')).toBeUndefined();
  });
  it('negative-float', () => {
    const r = runChecks(chain(), { cpm });
    expect(find(r, 'negative-float')).toMatchObject({ ids: ['B'] });
    expect(find(r, 'negative-float').message).toMatch(/Act B has negative float/);
  });
});
