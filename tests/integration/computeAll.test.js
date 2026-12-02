import { describe, it, expect } from 'vitest';
import { seed } from '../../src/lib/core.js';
import { migrateDB } from '../../src/lib/cpm/migrate.js';
import { computeAll } from '../../src/lib/engine.js';

const db = migrateDB(seed()).db;
const C = computeAll(db, 'P-001', '2026-10-05');

describe('computeAll with the CPM engine', () => {
  it('runs the engine for the project', () => {
    expect(C.cpm.ok).toBe(true);
    expect(C.cpmPlan.ok).toBe(true);
    expect(C.cpmStale).toBe(false);
    expect(C.baselineFinish).toBe('2027-01-29');
    expect(typeof C.forecastFinish).toBe('string');
  });

  it('puts CPM values and criticality on each activity', () => {
    const a = C.acts.find((x) => x.id === 'A-011');
    expect(a.cpm).not.toBe(null);
    expect(typeof a.isCritical).toBe('boolean');
    expect(C.acts.every((x) => 'isCritical' in x && 'isNearCritical' in x)).toBe(true);
    expect(C.erosion).toBeTypeOf('object');
  });

  it('keeps the epoxy demo scenario', () => {
    const p = C.procs.find((x) => x.id === 'PR-005');
    expect(p.st).toBe('red');
    expect(C.warnings.some((w) => w.title === 'Structural epoxy is expected after the planned start of Column Jacketing — Level 3.')).toBe(true);
  });

  it('keeps the ₱70,000 overrun scenario', () => {
    const c = C.costs.find((x) => x.id === 'C-03');
    expect(c.forecast).toBe(2070000);
    expect(c.label).toBe('Over Budget');
  });

  it('falls back to the last valid result when the schedule has errors', () => {
    const broken = JSON.parse(JSON.stringify(db));
    broken.projects.find((p) => p.id === 'P-001').lastValidCpm = C.cpm;
    broken.activities.find((a) => a.id === 'A-010').predecessors.push({ activityId: 'A-011', type: 'FS', lagWd: 0 });
    const B = computeAll(broken, 'P-001', '2026-10-05');
    expect(B.cpmStale).toBe(true);
    expect(B.cpmErrors.some((e) => e.code === 'cycle')).toBe(true);
    expect(B.cpm.ok).toBe(true);
    expect(B.acts.find((x) => x.id === 'A-011').cpm).not.toBe(null);
  });
});
