import { describe, it, expect } from 'vitest';
import { seedLibrary } from '../../src/lib/fragnets/library.js';
import { generate } from '../../src/lib/fragnets/generator.js';
import { computeCPM } from '../../src/lib/cpm/cpm.js';
import { makeCalendar } from '../../src/lib/cpm/calendar.js';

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
const g = generate({ library: lib, levels: ['L1', 'L2'], selection: SELECTION });
const r = computeCPM({ activities: g.activities, calendar: makeCalendar({}), projectStart: '2026-03-02' });
const short = (id) => {
  const [, rest] = id.split(':');
  const [code, inst] = rest.split('@');
  return inst === 'P' ? code : `${code}@${inst}`;
};

describe('two-level retrofit (§G8.3)', () => {
  it('creates 47 activities and 69 links with no check errors', () => {
    expect(g.activities.length).toBe(47);
    const links = g.activities.reduce((n, a) => n + a.predecessors.length, 0);
    expect(links).toBe(69);
    const c = g.report.linkCounts;
    expect(c.internal + c.chain + c.cross + c.wildcard).toBe(69);
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('finishes on working day 84', () => {
    expect(r.finish).toBe(84);
  });

  it('has the listed critical path', () => {
    expect(r.criticalPath.map(short)).toEqual([
      'M1', 'M2', 'M4', 'H1@L1', 'H2@L1', 'H4@L1', 'J1@L1', 'J1@L2', 'J2@L2', 'J3@L2', 'J4@L2', 'J5@L2', 'J6@L2', 'J8@L2',
      'TC1', 'TC2', 'TC5', 'D1', 'D2', 'D3', 'D4',
    ]);
  });

  const table = {
    'F13-EPX:EP5@L1': [23, 25, 41, 43, 18],
    'F13-EPX:EP5@L2': [23, 25, 41, 43, 18],
    'F11-CJK:J4@L1': [38, 43, 43, 48, 5],
    'F11-CJK:J1@L2': [33, 39, 33, 39, 0],
    'F11-CJK:J8@L2': [61, 68, 61, 68, 0],
    'F30-TNC:TC1@P': [68, 70, 68, 70, 0],
    'F02-DEMOB:D4@P': [82, 84, 82, 84, 0],
  };
  for (const [id, [ES, EF, LS, LF, TF]] of Object.entries(table))
    it(`${id}: ES ${ES} EF ${EF} LS ${LS} LF ${LF} TF ${TF}`, () => {
      expect(r.results[id]).toMatchObject({ ES, EF, LS, LF, TF });
    });
});

describe('cross-link rules', () => {
  it('skips cross-links whose other fragnet is not selected and reports them', () => {
    const g2 = generate({ library: lib, levels: ['L1', 'L2'], selection: SELECTION.filter((s) => s.fragnetId !== 'F13-EPX') });
    const skipped = g2.report.skipped.map((s) => s.link);
    expect(skipped).toContain('F13-EPX:EP5>F11-CJK:J4');
    expect(g2.report.skipped.find((s) => s.link === 'F13-EPX:EP5>F11-CJK:J4').reason).toMatch(/not selected/);
    expect(computeCPM({ activities: g2.activities, calendar: makeCalendar({}), projectStart: '2026-03-02' }).ok).toBe(true);
  });

  it('lets the user untick a suggested cross-link', () => {
    const g3 = generate({ library: lib, levels: ['L1', 'L2'], selection: SELECTION, crossLinkOff: ['F13-EPX:EP5>F11-CJK:J4'] });
    const j4 = g3.activities.find((a) => a.id === 'F11-CJK:J4@L1');
    expect(j4.predecessors.some((p) => p.activityId === 'F13-EPX:EP5@L1')).toBe(false);
    expect(g3.report.skipped.find((s) => s.link === 'F13-EPX:EP5>F11-CJK:J4').reason).toMatch(/unticked/);
  });

  it('skips wildcards when their named fragnet is not selected', () => {
    const g4 = generate({ library: lib, levels: ['L1'], selection: [levelSel('F11-CJK')].map((s) => ({ ...s, levels: ['L1'] })) });
    expect(g4.report.linkCounts.wildcard).toBe(0);
    expect(g4.report.skipped.some((s) => s.link.includes('*first activity'))).toBe(true);
  });

  it('links the next level up and the ground level', () => {
    const sel = [
      { fragnetId: 'F05-FTG', labelled: [{ key: 'FGA', label: 'Footing group A' }], quantities: { FGA: { ...sample('F05-FTG') } } },
      { fragnetId: 'F06-COL', levels: ['GF', 'L2'], quantities: { GF: { ...sample('F06-COL') }, L2: { ...sample('F06-COL') } } },
      { fragnetId: 'F07-BMS', levels: ['GF', 'L2'], quantities: { GF: { ...sample('F07-BMS') }, L2: { ...sample('F07-BMS') } } },
    ];
    const g5 = generate({ library: lib, levels: ['GF', 'L2'], selection: sel });
    const preds = (id) => g5.activities.find((a) => a.id === id).predecessors.map((p) => `${p.activityId} ${p.type}+${p.lagWd}`);
    expect(preds('F06-COL:C1@GF')).toContain('F05-FTG:FT4@FGA FS+3');
    expect(preds('F06-COL:C1@L2')).not.toContain('F05-FTG:FT4@FGA FS+3');
    expect(preds('F06-COL:C1@L2')).toContain('F07-BMS:B4@GF FS+3');
    expect(preds('F07-BMS:B1@L2')).toContain('F06-COL:C3@L2 FS+1');
  });

  it('applies the waterproofing link only to wet-area instances', () => {
    const sel = [
      {
        fragnetId: 'F27-WPRF',
        labelled: [
          { key: 'WA1', label: 'Toilets L1', levelTag: 'L1' },
          { key: 'WA2', label: 'Roof deck L2', levelTag: 'L2' },
        ],
        quantities: { WA1: { ...sample('F27-WPRF') }, WA2: { ...sample('F27-WPRF') } },
        wetArea: { WA1: true },
      },
      { fragnetId: 'F22-TILE', levels: ['L1', 'L2'], quantities: { L1: { ...sample('F22-TILE') }, L2: { ...sample('F22-TILE') } } },
    ];
    const g6 = generate({ library: lib, levels: ['L1', 'L2'], selection: sel });
    const p = (lv) => g6.activities.find((a) => a.id === `F22-TILE:TL1@${lv}`).predecessors.map((x) => x.activityId);
    expect(p('L1')).toContain('F27-WPRF:WP4@WA1');
    expect(p('L2')).not.toContain('F27-WPRF:WP4@WA2');
  });
});
