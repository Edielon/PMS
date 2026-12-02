import { describe, it, expect } from 'vitest';
import { seed } from '../../src/lib/core.js';
import { migrateDB, projectCPM, convertLegacyActivities } from '../../src/lib/cpm/migrate.js';

const original = seed();
const { db, report } = migrateDB(seed());
const norbert = db.projects.find((p) => p.id === 'P-001');
const plan = projectCPM(db, 'P-001');

describe('migrateDB', () => {
  it('bumps the data version and keeps every activity', () => {
    expect(db.version).toBe(2);
    expect(db.activities.length).toBe(original.activities.length);
  });

  it('gives Norbert a Mon–Fri calendar and the interim-logic flag', () => {
    expect(norbert.calendar.workDays).toEqual([1, 2, 3, 4, 5]);
    expect(norbert.calendar.holidays).toEqual([]);
    expect(norbert).toMatchObject({ nearCriticalThresholdWd: 5, largeLagWd: 10, targetFinish: null, interimLogic: true, levels: [], generationInstances: [] });
  });

  it('converts activities to durations and predecessor lists', () => {
    const a = db.activities.find((x) => x.id === 'A-011');
    expect(Number.isInteger(a.durationWd)).toBe(true);
    expect(a.predecessors[0].activityId).toBe('A-010');
    expect(a).not.toHaveProperty('crit');
    const done = db.activities.find((x) => x.id === 'A-001');
    expect(done).toMatchObject({ actualStart: '2026-03-02', actualFinish: '2026-03-12', percentComplete: 100 });
  });

  it('reproduces Hanny’s planned dates exactly with no check errors', () => {
    expect(plan.ok).toBe(true);
    expect(plan.errors).toEqual([]);
    for (const a of original.activities.filter((x) => x.pid === 'P-001')) {
      expect([a.id, plan.results[a.id].esDate]).toEqual([a.id, a.ps]);
      expect([a.id, plan.results[a.id].efDate]).toEqual([a.id, a.pf]);
    }
    expect(plan.finishDate).toBe('2027-01-29');
    expect(plan.results['A-011'].esDate).toBe('2026-10-15');
  });

  it('stores a baseline CPM snapshot and keeps the existing baseline date', () => {
    expect(norbert.baseline.date).toBe('2026-02-26');
    expect(norbert.baseline.cpm.finishDate).toBe('2027-01-29');
    expect(norbert.baseline.cpm.acts['A-011'].esDate).toBe('2026-10-15');
  });

  it('migrates the other demo projects without errors', () => {
    for (const p of db.projects) expect([p.id, projectCPM(db, p.id).ok]).toEqual([p.id, true]);
  });

  it('is idempotent', () => {
    const again = migrateDB(JSON.parse(JSON.stringify(db)));
    expect(again.db).toEqual(db);
  });

  it('converts newly imported date-based activities in a migrated project', () => {
    const d2 = migrateDB(seed()).db;
    d2.activities.push(
      { id: 'A-950', pid: 'P-001', name: 'Imported 1', ps: '2027-02-01', pf: '2027-02-05', pred: 'A-021', dep: 'FS', ms: false, as: '', af: '', actual: 0 },
      { id: 'A-951', pid: 'P-001', name: 'Imported 2', ps: '2027-02-08', pf: '2027-02-10', pred: 'A-950', dep: 'FS', ms: false, as: '', af: '', actual: 0 },
    );
    convertLegacyActivities(d2, 'P-001', ['A-950', 'A-951']);
    const r = projectCPM(d2, 'P-001');
    expect(r.ok).toBe(true);
    expect(d2.activities.find((a) => a.id === 'A-951').durationWd).toBe(3);
    expect(r.results['A-951'].esDate).toBe('2027-02-08');
    expect(r.results['A-951'].efDate).toBe('2027-02-10');
  });

  it('reports links it could not reproduce', () => {
    expect(Array.isArray(report)).toBe(true);
  });
});

describe('projectCPM reads the prototype progress fields', () => {
  it('uses as/af/actual written by the Update progress form', () => {
    const d = migrateDB(seed()).db;
    const a = d.activities.find((x) => x.id === 'A-011');
    a.as = '2026-10-15';
    a.actual = 50;
    const r = projectCPM(d, 'P-001', { dataDate: '2026-10-20' });
    expect(r.results['A-011'].state).toBe('active');
    expect(r.results['A-011'].remainingWd).toBe(Math.ceil(a.durationWd * 0.5));
    a.af = '2026-11-30';
    a.actual = 100;
    expect(projectCPM(d, 'P-001', { dataDate: '2026-12-01' }).results['A-011'].state).toBe('done');
  });
});
