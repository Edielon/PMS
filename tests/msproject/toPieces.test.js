// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseMspdi } from '../../src/lib/msproject/mspdi.js';
import { toPieces } from '../../src/lib/msproject/toPieces.js';

const SAMPLE = readFileSync('tests/msproject/fixtures/sample-template.xml', 'utf8');
const r = toPieces(parseMspdi(SAMPLE), { fileName: 'Retrofit pieces.xml' });
const piece = (id) => r.pieces.find((p) => p.id === id);
const act = (pid, code) => piece(pid).activities.find((a) => a.code === code);
const COL = 'MSP-COLUMN-JACKETING';
const WALL = 'MSP-WALL-STRENGTHENING';
const LOOSE = 'MSP-RETROFIT-PIECES';

describe('toPieces on the sample template', () => {
  it('makes one piece per top-level summary, plus one for loose tasks', () => {
    expect(r.pieces.map((p) => [p.id, p.name, p.activities.map((a) => a.code).join(' ')])).toEqual([
      [COL, 'Column jacketing', 'T3 T4 T5 T6 T7 T8 T9'],
      [WALL, 'Wall strengthening', 'T11 T12 T13 T15 T16'],
      [LOOSE, 'Retrofit pieces (tasks without a summary)', 'T17'],
    ]);
    expect(piece(COL)).toMatchObject({
      category: 'MS Project templates',
      repeatPer: 'level or area',
      levelChain: null,
      source: { kind: 'msproject', file: 'Retrofit pieces.xml', pieceKey: 'Column jacketing' },
    });
  });
  it('converts durations to working days', () => {
    const durs = Object.fromEntries([...piece(COL).activities, ...piece(WALL).activities].map((a) => [a.code, a.durationWd]));
    expect(durs).toEqual({ T3: 2, T4: 2, T5: 3, T6: 2, T7: 1, T8: 3, T9: 0, T11: 5, T12: 3, T13: 1, T15: 0, T16: 1 });
  });
  it('keeps nested summary names as the group', () => {
    expect(act(COL, 'T3').group).toBe('Prepare');
    expect(act(COL, 'T5').group).toBe('');
  });
  it('keeps internal links with their type and lag, expanding summary links', () => {
    expect(act(COL, 'T4').predecessors).toEqual([{ activity: 'T3', type: 'FS', lagWd: 0 }]);
    expect(act(COL, 'T5').predecessors).toEqual([{ activity: 'T4', type: 'SS', lagWd: 1 }]);
    expect(act(COL, 'T6').predecessors).toEqual([
      { activity: 'T5', type: 'FF', lagWd: 1 },
      { activity: 'T4', type: 'FS', lagWd: 0 },
    ]);
    expect(act(COL, 'T7').predecessors).toEqual([{ activity: 'T6', type: 'FS', lagWd: -1 }]);
    expect(act(COL, 'T8').predecessors).toEqual([{ activity: 'T7', type: 'FS', lagWd: 3 }]);
    expect(act(WALL, 'T12').predecessors).toEqual([{ activity: 'T11', type: 'SF', lagWd: 0 }]);
    expect(act(WALL, 'T13').predecessors).toEqual([{ activity: 'T12', type: 'FS', lagWd: 0 }]);
  });
  it('turns links between pieces into suggested cross-links scoped to the same level', () => {
    expect(r.crossLinks.map((c) => [c.from, c.to, c.type, c.lagWd, c.scope])).toEqual([
      [`${LOOSE}:T17`, `${WALL}:T11`, 'FS', 0, 'same level'],
      [`${COL}:T9`, `${WALL}:T11`, 'FS', 0, 'same level'],
      [`${COL}:T5`, `${WALL}:T12`, 'FS', 0, 'same level'],
    ]);
  });
  it('stores constraint dates as working-day offsets from the template start (D11)', () => {
    const c = (pid, code) => act(pid, code).constraint;
    expect(c(COL, 'T3')).toBe(null);
    expect(c(COL, 'T7')).toEqual({ type: 'SNET', offsetWd: 4 }); // 9 Jan is a holiday in the template
    expect(c(COL, 'T8')).toEqual({ type: 'FNLT', offsetWd: 13 });
    expect(c(COL, 'T9')).toEqual({ type: 'MFO', offsetWd: 14 });
    expect(c(WALL, 'T11')).toEqual({ type: 'SNLT', offsetWd: 9 });
    expect(c(WALL, 'T12')).toEqual({ type: 'FNET', offsetWd: 18 });
    expect(c(WALL, 'T13')).toEqual({ type: 'MSO', offsetWd: 19 });
    expect(c(WALL, 'T16')).toEqual({ type: 'ALAP', offsetWd: null });
  });
  it('keeps custom fields by their field name', () => {
    expect(act(COL, 'T3').customFields).toEqual({ Text1: 'Mason' });
  });
  it('reports every approximation and skipped item', () => {
    const codes = new Set(r.issues.map((i) => i.code));
    for (const c of ['rounded-duration', 'rounded-lag', 'elapsed', 'lag-format', 'summary-link', 'cross-project', 'progress', 'manual', 'inactive', 'alap', 'loose-tasks', 'calendar'])
      expect([c, codes.has(c)]).toEqual([c, true]);
    expect(r.issues.find((i) => i.code === 'inactive').message).toMatch(/Old method/);
    expect(r.issues.every((i) => i.severity === 'warning')).toBe(true);
  });
  it('warns when the template is scheduled from its finish', () => {
    const x = toPieces(parseMspdi(SAMPLE.replace('<ScheduleFromStart>1', '<ScheduleFromStart>0')), { fileName: 'a.xml' });
    expect(x.issues.map((i) => i.code)).toContain('schedule-from-finish');
  });
});
