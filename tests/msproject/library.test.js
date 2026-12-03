// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { seed } from '../../src/lib/core.js';
import { migrateDB, projectCPM } from '../../src/lib/cpm/migrate.js';
import { seedLibrary, editRate, validateLibrary } from '../../src/lib/fragnets/library.js';
import { importTemplates, reReadTemplates, setPieceOptions, setCrossLinkScope } from '../../src/lib/fragnets/templates.js';
import { generate } from '../../src/lib/fragnets/generator.js';
import { createGeneratedProject } from '../../src/lib/fragnets/project.js';
import { crossLinkId } from '../../src/lib/fragnets/links.js';

const SAMPLE = readFileSync('tests/msproject/fixtures/sample-template.xml', 'utf8');
const FILE = 'Retrofit pieces.xml';
const COL = 'MSP-COLUMN-JACKETING';
const WALL = 'MSP-WALL-STRENGTHENING';
const LOOSE = 'MSP-RETROFIT-PIECES';
const imp = (lib = seedLibrary(), text = SAMPLE) => importTemplates(lib, { fileName: FILE, text }, { by: 'PM', at: '2026-12-03' });
const piece = (lib, id) => lib.fragnets.find((f) => f.id === id);
const act = (lib, id, code) => piece(lib, id).activities.find((a) => a.code === code);
const dropTask = (text, uid) => text.replace(new RegExp(`<Task>\\s*<UID>${uid}</UID>[\\s\\S]*?</Task>`), '');

describe('importTemplates', () => {
  const r = imp();
  it('adds the pieces to the library next to the fragnets, as a new version', () => {
    expect(r.ok).toBe(true);
    expect(r.lib.fragnets).toHaveLength(33);
    expect(r.lib.current).toBe('0.1-draft.1');
    expect(r.lib.templateFiles[FILE].text).toBe(SAMPLE);
    expect(validateLibrary({ fragnets: r.lib.fragnets, suggestedCrossLinks: r.lib.crossLinks })).toEqual({ ok: true, errors: [] });
  });
  it('reports pieces, activities, links by type and issues', () => {
    expect(r.report.pieces.map((p) => p.id)).toEqual([COL, WALL, LOOSE]);
    expect(r.report.activityCount).toBe(13);
    expect(r.report.links).toEqual({ FS: 11, SS: 1, FF: 1, SF: 1 });
    expect(r.report.crossLinks).toBe(3);
    expect(r.report.issues.length).toBeGreaterThan(10);
  });
  it('refuses a file that is not MS Project XML', () => {
    const bad = importTemplates(seedLibrary(), { fileName: 'x.xml', text: '<svg/>' });
    expect(bad.ok).toBe(false);
    expect(bad.errors[0]).toMatch(/not an MS Project file/);
  });
});

describe('re-importing keeps the user edits (D14)', () => {
  const edited = () => {
    let lib = imp().lib;
    lib = editRate(lib, COL, 'T5', { durationWd: 9 }, 'PM');
    lib = setPieceOptions(lib, COL, { repeatPer: 'level', levelChain: { from: 'T9', to: 'T3', type: 'FS', lagWd: 0 } }).lib;
    return setCrossLinkScope(lib, `${COL}:T5>${WALL}:T12`, 'all instances');
  };
  it('keeps edited durations, repeat settings, chains and scopes; lists removed activities', () => {
    const r = imp(edited(), dropTask(SAMPLE, 8).replace('<Duration>PT16H0M0S</Duration><DurationFormat>7</DurationFormat>\n      <ConstraintType>0', '<Duration>PT24H0M0S</Duration><DurationFormat>7</DurationFormat>\n      <ConstraintType>0'));
    expect(r.ok).toBe(true);
    expect(act(r.lib, COL, 'T5')).toMatchObject({ durationWd: 9, userEdited: true });
    expect(act(r.lib, COL, 'T3').durationWd).toBe(3);
    expect(piece(r.lib, COL)).toMatchObject({ repeatPer: 'level', levelChain: { from: 'T9', to: 'T3' } });
    expect(r.lib.crossLinks.find((l) => crossLinkId(l) === `${COL}:T5>${WALL}:T12`).scope).toBe('all instances');
    expect(r.report.removed).toEqual([{ piece: COL, code: 'T8', name: 'Cure' }]);
    expect(r.lib.fragnets).toHaveLength(33);
  });
  it('drops a level chain or cross-link whose activity was removed, and says so', () => {
    const r = imp(edited(), dropTask(SAMPLE, 9));
    expect(piece(r.lib, COL).levelChain).toBe(null);
    expect(r.report.dropped.join('\n')).toMatch(/level chain T9 → T3/);
  });
  it('reReadTemplates re-runs the rules on the stored file and keeps edits', () => {
    const r = reReadTemplates(edited(), { by: 'PM', at: '2026-12-04' });
    expect(r.reports).toHaveLength(1);
    expect(act(r.lib, COL, 'T5').durationWd).toBe(9);
    expect(r.lib.versions.at(-1).note).toMatch(/re-read 1 stored/);
  });
  it('setPieceOptions refuses a level chain on a piece that repeats per project', () => {
    expect(setPieceOptions(imp().lib, COL, { repeatPer: 'project', levelChain: { from: 'T9', to: 'T3', type: 'FS', lagWd: 0 } }).ok).toBe(false);
  });
});

describe('generating from imported pieces (end to end)', () => {
  const lib = imp().lib;
  const levels = ['L1', 'L2'];
  const selection = [COL, WALL, LOOSE].map((fragnetId) => ({ fragnetId, levels }));
  it('copies link types, leads and constraint offsets; is not a draft', () => {
    const g = generate({ library: lib, levels, selection });
    const a = (id) => g.activities.find((x) => x.id === id);
    expect(g.activities).toHaveLength(26);
    expect(a(`${COL}:T6@L1`).predecessors).toContainEqual({ activityId: `${COL}:T5@L1`, type: 'FF', lagWd: 1 });
    expect(a(`${COL}:T7@L2`).predecessors).toEqual([{ activityId: `${COL}:T6@L2`, type: 'FS', lagWd: -1 }]);
    expect(a(`${COL}:T7@L1`).constraintOffset).toEqual({ type: 'SNET', offsetWd: 4 });
    // same-level cross-links: COL:T9 -> WALL:T11 on L1 and on L2 only
    expect(a(`${WALL}:T11@L1`).predecessors.map((p) => p.activityId)).toEqual([`${LOOSE}:T17@L1`, `${COL}:T9@L1`]);
    expect(g.report.draft).toBe(false);
  });
  it('creates a project whose schedule computes, with constraints dated from its start', () => {
    const db = migrateDB(seed()).db;
    const res = createGeneratedProject(db, { library: lib, info: { name: 'Template test', start: '2027-01-04' }, levels, selection, by: 'PM', rd: '2026-10-05' });
    expect(res.ok).toBe(true);
    const t7 = db.activities.find((x) => x.id === `${COL}:T7@L1`);
    expect(t7.constraint).toEqual({ type: 'SNET', date: '2027-01-08' });
    expect(t7.constraintOffset).toBeUndefined();
    const plan = projectCPM(db, res.pid);
    expect(plan.ok).toBe(true);
    expect(plan.errors).toEqual([]);
    expect(plan.results[`${COL}:T7@L1`].esDate >= '2027-01-08').toBe(true);
  });
});
