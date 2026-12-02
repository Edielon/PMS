import { describe, it, expect } from 'vitest';
import { seed } from '../src/lib/core.js';
import { migrateDB } from '../src/lib/cpm/migrate.js';
import { parseImport } from '../src/lib/importData.js';

const exported = () => JSON.stringify(migrateDB(seed()).db);

describe('parseImport', () => {
  it('accepts a file exported from PMS and summarises it', () => {
    const r = parseImport(exported());
    expect(r.ok).toBe(true);
    expect(r.summary).toEqual({ projects: 3, activities: seed().activities.length });
    expect(r.db.version).toBe(2);
  });

  it('upgrades an old-format (version 1) export', () => {
    const r = parseImport(JSON.stringify(seed()));
    expect(r.ok).toBe(true);
    expect(r.db.version).toBe(2);
    expect(r.db.activities.every((a) => Number.isInteger(a.durationWd))).toBe(true);
  });

  it('refuses text that is not JSON', () => {
    const r = parseImport('not json {');
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/not a valid JSON file/);
  });

  it('refuses JSON that is not a PMS export', () => {
    expect(parseImport(JSON.stringify({ hello: 1 })).errors.join(' ')).toMatch(/not a PMS data export/);
    expect(parseImport(JSON.stringify({ version: 9, projects: [], activities: [] })).errors.join(' ')).toMatch(/version 9/);
  });

  it('refuses activities that belong to no project', () => {
    const d = JSON.parse(exported());
    d.activities[0].pid = 'P-999';
    expect(parseImport(JSON.stringify(d)).errors.join(' ')).toMatch(/A-001.*P-999/);
  });

  it('refuses a file whose schedule cannot be calculated, without throwing', () => {
    const d = JSON.parse(exported());
    d.projects[0].calendar.holidays = ['not-a-date'];
    const r = parseImport(JSON.stringify(d));
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/P-001/);
  });

  it('fills in missing optional lists', () => {
    const d = JSON.parse(exported());
    delete d.risks;
    delete d.evaluations;
    const r = parseImport(JSON.stringify(d));
    expect(r.ok).toBe(true);
    expect(r.db.risks).toEqual([]);
    expect(r.db.evaluations).toEqual([]);
  });
});
