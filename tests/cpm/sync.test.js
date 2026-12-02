import { describe, it, expect } from 'vitest';
import { seed } from '../../src/lib/core.js';
import { migrateDB, projectCPM } from '../../src/lib/cpm/migrate.js';
import { syncPlannedDates, approveBaseline } from '../../src/lib/cpm/sync.js';

const fresh = () => migrateDB(seed()).db;

describe('syncPlannedDates', () => {
  it('gives a new, unbaselined activity planned dates from the engine', () => {
    const db = fresh();
    db.activities.push({ id: 'A-900', pid: 'P-001', name: 'New work', durationWd: 4, predecessors: [{ activityId: 'A-011', type: 'FS', lagWd: 0 }], ps: '', pf: '' });
    syncPlannedDates(db, 'P-001');
    const a = db.activities.find((x) => x.id === 'A-900');
    const plan = projectCPM(db, 'P-001');
    expect(a.ps).toBe(plan.results['A-900'].esDate);
    expect(a.pf).toBe(plan.results['A-900'].efDate);
  });

  it('leaves baselined activities untouched', () => {
    const db = fresh();
    const a11 = db.activities.find((x) => x.id === 'A-011');
    a11.durationWd += 10;
    syncPlannedDates(db, 'P-001');
    expect(a11.pf).toBe('2026-12-04');
  });

  it('does nothing when the schedule has errors', () => {
    const db = fresh();
    db.activities.push({ id: 'A-901', pid: 'P-001', name: 'Broken', durationWd: 2, predecessors: [{ activityId: 'NOPE', type: 'FS', lagWd: 0 }], ps: 'x', pf: 'y' });
    syncPlannedDates(db, 'P-001');
    expect(db.activities.find((x) => x.id === 'A-901').ps).toBe('x');
  });
});

describe('approveBaseline', () => {
  it('stores a CPM snapshot and rewrites every planned date from the engine', () => {
    const db = fresh();
    const a11 = db.activities.find((x) => x.id === 'A-011');
    a11.durationWd += 5;
    const ok = approveBaseline(db, 'P-001', { date: '2026-10-05', by: 'PM' });
    expect(ok).toBe(true);
    const p = db.projects.find((x) => x.id === 'P-001');
    const plan = projectCPM(db, 'P-001');
    expect(p.baseline).toMatchObject({ date: '2026-10-05', by: 'PM' });
    expect(p.baseline.cpm.finish).toBe(plan.finish);
    expect(a11.pf).toBe(plan.results['A-011'].efDate);
    expect(p.baseline.acts['A-011']).toEqual({ ps: a11.ps, pf: a11.pf });
  });

  it('refuses when the schedule has errors', () => {
    const db = fresh();
    db.activities.find((x) => x.id === 'A-010').predecessors.push({ activityId: 'A-011', type: 'FS', lagWd: 0 });
    expect(approveBaseline(db, 'P-001', { date: '2026-10-05', by: 'PM' })).toBe(false);
  });
});
