import { describe, it, expect } from 'vitest';
import { seed } from '../src/lib/core.js';
import { migrateDB, projectCPM } from '../src/lib/cpm/migrate.js';
import { approveBaseline } from '../src/lib/cpm/sync.js';
import { floatErosion } from '../src/lib/cpm/baseline.js';
import { computeCPM } from '../src/lib/cpm/cpm.js';
import { makeCalendar, dateAt, nextWorkDay } from '../src/lib/cpm/calendar.js';
import { seedLibrary } from '../src/lib/fragnets/library.js';
import { buildInstances, generateActivities } from '../src/lib/fragnets/generator.js';

const cal = makeCalendar({});
const START = '2026-03-02';
const fs = (activityId, lagWd = 0) => ({ activityId, type: 'FS', lagWd });

const v1Project = (acts) => ({
  version: 1,
  projects: [{ id: 'PX', name: 'X', start: '2026-03-02', finish: '2026-12-31', baseline: null }],
  activities: acts.map((a) => ({ pid: 'PX', as: '', af: '', actual: 0, dep: 'FS', ms: false, ...a })),
  procurements: [],
});

describe('C1: activities with no predecessor keep their planned start', () => {
  it('migration reproduces a later start without a predecessor', () => {
    const { db } = migrateDB(
      v1Project([
        { id: 'A-1', name: 'One', ps: '2026-03-02', pf: '2026-03-06', pred: '' },
        { id: 'A-2', name: 'Two', ps: '2026-05-04', pf: '2026-05-08', pred: '' },
        { id: 'A-3', name: 'Three', ps: '2026-08-03', pf: '2026-08-07', pred: 'A-2' },
      ]),
    );
    const r = projectCPM(db, 'PX');
    expect(r.ok).toBe(true);
    expect(r.results['A-2'].esDate).toBe('2026-05-04');
    expect(r.results['A-3'].esDate).toBe('2026-08-03');
  });

  it('the engine honours startNoEarlierThan', () => {
    const r = computeCPM({ activities: [{ id: 'A', durationWd: 2, predecessors: [], startNoEarlierThan: dateAt(cal, START, 4) }], calendar: cal, projectStart: START });
    expect(r.results.A.ES).toBe(4);
  });
});

describe('I1: blank crews use the default', () => {
  it('does not produce an infinite duration', () => {
    const lib = seedLibrary();
    const inst = buildInstances({ library: lib, selection: [{ fragnetId: 'F04-EARTH', quantities: { P: { site_area_m2: 600 } }, crews: { P: { E1: '' } } }] });
    const a = generateActivities(lib, inst).activities.find((x) => x.id === 'F04-EARTH:E1@P');
    expect(a).toMatchObject({ crewsUsed: 1, durationWd: 3 });
  });
});

describe('I2: approving a baseline snapshots the reporting-date run', () => {
  it('shows no slip and no float erosion right after approval', () => {
    const db = migrateDB(seed()).db;
    expect(approveBaseline(db, 'P-001', { date: '2026-10-05', by: 'PM', rd: '2026-10-05' })).toBe(true);
    const p = db.projects.find((x) => x.id === 'P-001');
    const now = projectCPM(db, 'P-001', { dataDate: '2026-10-05' });
    expect(p.baseline.cpm.finish).toBe(now.finish);
    expect(Object.values(floatErosion(p.baseline.cpm, now)).every((e) => e === null || e === 0)).toBe(true);
  });
});

describe('I3: invalid dates fail fast instead of hanging', () => {
  it('nextWorkDay throws on an empty or invalid date', () => {
    expect(() => nextWorkDay(cal, '')).toThrow(/date/i);
    expect(() => nextWorkDay(cal, undefined)).toThrow(/date/i);
  });
});

describe('I4: migrated projects keep their critical path', () => {
  it('leaves targetFinish empty so the longest path is critical', () => {
    const db = migrateDB(seed()).db;
    for (const pid of ['P-001', 'P-002', 'P-003']) {
      expect(db.projects.find((p) => p.id === pid).targetFinish).toBe(null);
      const r = projectCPM(db, pid);
      expect([pid, Object.values(r.results).some((x) => x.isCritical)]).toEqual([pid, true]);
    }
  });
});

describe('I6: a milestone after an FS link sits on its predecessor finish date', () => {
  it('matches MS Project finish-milestone dating', () => {
    const r = computeCPM({
      activities: [{ id: 'A', durationWd: 3, predecessors: [] }, { id: 'M', durationWd: 0, predecessors: [fs('A')] }],
      calendar: cal,
      projectStart: START,
    });
    expect(r.finishDate).toBe('2026-03-04');
    expect(r.results.M.esDate).toBe('2026-03-04');
    expect(r.results.M.efDate).toBe('2026-03-04');
  });
  it('a start milestone at day 0 stays on the start date', () => {
    const r = computeCPM({ activities: [{ id: 'S', durationWd: 0, predecessors: [] }], calendar: cal, projectStart: START });
    expect(r.results.S.esDate).toBe('2026-03-02');
  });
  it('migration links a milestone on its predecessor finish date with FS+0', () => {
    const { db } = migrateDB(
      v1Project([
        { id: 'A-1', name: 'One', ps: '2026-03-02', pf: '2026-03-06', pred: '' },
        { id: 'M-1', name: 'Done', ps: '2026-03-06', pf: '2026-03-06', pred: 'A-1', ms: true },
      ]),
    );
    expect(db.activities.find((a) => a.id === 'M-1').predecessors).toEqual([{ activityId: 'A-1', type: 'FS', lagWd: 0 }]);
    expect(projectCPM(db, 'PX').results['M-1'].esDate).toBe('2026-03-06');
  });
});

describe('I7: out-of-sequence progress does not create false negative float', () => {
  it('ignores FS links into finished successors in the backward pass', () => {
    const d = (i) => dateAt(cal, START, i);
    const r = computeCPM({
      activities: [
        { id: 'A', durationWd: 10, predecessors: [], actualStart: d(0), percentComplete: 50 },
        { id: 'B', durationWd: 2, predecessors: [fs('A')], actualStart: d(1), actualFinish: d(2) },
        { id: 'C', durationWd: 1, predecessors: [fs('A')] },
      ],
      calendar: cal,
      projectStart: START,
      dataDate: d(5),
    });
    expect(r.results.A.TF).toBeGreaterThanOrEqual(0);
  });
});
