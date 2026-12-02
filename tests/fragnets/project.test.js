import { describe, it, expect } from 'vitest';
import { seed } from '../../src/lib/core.js';
import { migrateDB, projectCPM } from '../../src/lib/cpm/migrate.js';
import { seedLibrary } from '../../src/lib/fragnets/library.js';
import { createGeneratedProject } from '../../src/lib/fragnets/project.js';
import { makeCalendar, dateAt } from '../../src/lib/cpm/calendar.js';

const lib = seedLibrary();
const sample = (id) => lib.fragnets.find((f) => f.id === id).sampleQuantities;
const levelSel = (id) => ({ fragnetId: id, levels: ['L1', 'L2'], quantities: { L1: { ...sample(id) }, L2: { ...sample(id) } } });
const SELECTION = [
  { fragnetId: 'F01-MOB' },
  levelSel('F03-HACK'),
  levelSel('F13-EPX'),
  levelSel('F11-CJK'),
  { fragnetId: 'F30-TNC', quantities: { P: { ...sample('F30-TNC') } } },
  { fragnetId: 'F02-DEMOB' },
];

describe('createGeneratedProject', () => {
  const db = migrateDB(seed()).db;
  const before = JSON.stringify(db.activities.filter((a) => a.pid === 'P-001'));
  const out = createGeneratedProject(db, {
    library: lib,
    info: { name: 'Two-level retrofit test', start: '2026-03-02', workDays: [1, 2, 3, 4, 5, 6] },
    levels: ['L1', 'L2'],
    selection: SELECTION,
    by: 'PM',
    rd: '2026-03-02',
  });

  it('adds a new draft project and its 47 activities', () => {
    expect(out.ok).toBe(true);
    const p = db.projects.find((x) => x.id === out.pid);
    expect(p).toMatchObject({ name: 'Two-level retrofit test', start: '2026-03-02', levels: ['L1', 'L2'], baseline: null, generated: true });
    expect(p.generationInstances.length).toBe(9);
    expect(db.activities.filter((a) => a.pid === out.pid).length).toBe(47);
  });

  it('sets planned dates from the CPM engine and finishes after 84 working days', () => {
    const r = projectCPM(db, out.pid);
    expect(r.ok).toBe(true);
    expect(r.finish).toBe(84);
    const p = db.projects.find((x) => x.id === out.pid);
    expect(p.finish).toBe(dateAt(makeCalendar({}), '2026-03-02', 83));
    const d4 = db.activities.find((a) => a.id === 'F02-DEMOB:D4@P');
    expect(d4.pf).toBe(r.results['F02-DEMOB:D4@P'].efDate);
    expect(d4).toMatchObject({ pid: out.pid, actual: 0, as: '', af: '', ms: false, generated: true });
  });

  it('leaves Norbert untouched', () => {
    expect(JSON.stringify(db.activities.filter((a) => a.pid === 'P-001'))).toBe(before);
  });

  it('refuses invalid input and adds nothing', () => {
    const n = db.projects.length;
    const bad = createGeneratedProject(db, {
      library: lib,
      info: { name: 'Bad', start: '2026-03-02', workDays: [1, 2, 3, 4, 5, 6] },
      levels: ['L1', 'L1'],
      selection: [],
      by: 'PM',
      rd: '2026-03-02',
    });
    expect(bad.ok).toBe(false);
    expect(bad.errors.join('\n')).toMatch(/more than once/);
    expect(db.projects.length).toBe(n);
  });
});
