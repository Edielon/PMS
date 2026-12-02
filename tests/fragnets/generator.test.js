import { describe, it, expect } from 'vitest';
import { seedLibrary } from '../../src/lib/fragnets/library.js';
import { buildInstances, generateActivities } from '../../src/lib/fragnets/generator.js';
import { computeCPM } from '../../src/lib/cpm/cpm.js';
import { makeCalendar } from '../../src/lib/cpm/calendar.js';

const lib = seedLibrary();
const cal = makeCalendar({});
const run = (activities) => computeCPM({ activities, calendar: cal, projectStart: '2026-03-02' });

/** One instance of a fragnet with its sample quantities and default crews. */
function single(fragnetId, quantities) {
  const f = lib.fragnets.find((x) => x.id === fragnetId);
  const key = f.repeatPer === 'project' ? 'P' : f.repeatPer === 'level' ? 'L1' : 'S1';
  const sel = {
    fragnetId,
    levels: f.repeatPer === 'level' ? ['L1'] : undefined,
    labelled: !['project', 'level'].includes(f.repeatPer) ? [{ key: 'S1', label: 'Sample' }] : undefined,
    quantities: { [key]: quantities || { ...f.sampleQuantities } },
  };
  const instances = buildInstances({ library: lib, selection: [sel] });
  return { key, ...generateActivities(lib, instances) };
}

// §G8.2 table, copied verbatim
const FINISH = {
  'F01-MOB': 10, 'F02-DEMOB': 11, 'F03-HACK': 18, 'F04-EARTH': 15, 'F05-FTG': 19, 'F06-COL': 25,
  'F07-BMS': 38, 'F08-SOG': 28, 'F09-STAIR': 22, 'F10-STEEL': 21, 'F11-CJK': 35, 'F12-BJK': 33,
  'F13-EPX': 15, 'F14-CFRP': 28, 'F15-SPALL': 16, 'F16-SHW': 22, 'F17-BRACE': 15, 'F18-ANCH': 8,
  'F19-FTGEN': 31, 'F20-CHB': 14, 'F21-PLAS': 16, 'F22-TILE': 30, 'F23-CEIL': 38, 'F24-PAINT': 38,
  'F25-DW': 5, 'F26-ROOF': 14, 'F27-WPRF': 24, 'F28-PLUMB': 11, 'F29-ELEC': 20, 'F30-TNC': 6,
};

describe('single-fragnet fixtures (§G8.2)', () => {
  for (const [id, finish] of Object.entries(FINISH))
    it(`${id} finishes on working day ${finish}`, () => {
      const r = run(single(id).activities);
      expect(r.ok).toBe(true);
      expect(r.finish).toBe(finish);
    });

  it('F11-CJK spot check', () => {
    const { activities } = single('F11-CJK');
    const r = run(activities);
    const at = (c) => r.results[`F11-CJK:${c}@L1`];
    const exp = { J1: [0, 6], J2: [1, 9], J3: [9, 10], J4: [10, 15], J5: [15, 26], J6: [26, 28], J7: [29, 30], J8: [28, 35] };
    for (const [c, [ES, EF]] of Object.entries(exp)) expect([c, at(c).ES, at(c).EF]).toEqual([c, ES, EF]);
    expect(at('J7').TF).toBe(5);
    expect(r.criticalPath.map((id) => id.split(':')[1].split('@')[0])).toEqual(['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J8']);
  });

  it('F20-CHB spot check (SS link and 0-day milestone)', () => {
    const r = run(single('F20-CHB').activities);
    const at = (c) => r.results[`F20-CHB:${c}@L1`];
    expect([at('W1').ES, at('W1').EF]).toEqual([0, 1]);
    expect([at('W2').ES, at('W2').EF]).toEqual([1, 14]);
    expect([at('W3').ES, at('W3').EF, at('W3').TF]).toEqual([4, 12, 2]);
    expect([at('W4').ES, at('W4').EF]).toEqual([14, 14]);
    expect(r.criticalPath.map((id) => id.split(':')[1].split('@')[0])).toEqual(['W1', 'W2', 'W4']);
  });
});

describe('generated activities', () => {
  it('use the §G4.2 id, name and source fields', () => {
    const { activities } = single('F11-CJK');
    const j1 = activities.find((a) => a.id === 'F11-CJK:J1@L1');
    expect(j1).toMatchObject({
      name: 'Surface preparation and chipping (roughening) — L1',
      wbsGroup: 'Column jacketing (RC jacket)',
      sourceFragnetId: 'F11-CJK',
      sourceCode: 'J1',
      instanceKey: 'L1',
      libraryVersion: '0.1-draft',
      quantity: 96,
      unit: 'm2',
      crewsUsed: 2,
      rateUsed: 8,
      generated: true,
      durationWd: 6,
    });
    expect(activities.find((a) => a.id === 'F11-CJK:J3@L1').basis).toBe('follow adhesive manufacturer data');
  });

  it('quantity 0 or blank makes a 0-day milestone and keeps the logic connected', () => {
    const f = lib.fragnets.find((x) => x.id === 'F11-CJK');
    const { activities, notApplicable } = single('F11-CJK', { ...f.sampleQuantities, col_surface_m2: 0, jacket_dowels_pcs: '' });
    expect(notApplicable).toEqual(['F11-CJK:J1@L1', 'F11-CJK:J2@L1']);
    expect(activities.find((a) => a.id === 'F11-CJK:J1@L1').durationWd).toBe(0);
    expect(activities.find((a) => a.id === 'F11-CJK:J4@L1').predecessors.map((p) => p.activityId)).toEqual(['F11-CJK:J1@L1', 'F11-CJK:J3@L1']);
    expect(run(activities).ok).toBe(true);
  });

  it('crews per instance override the default', () => {
    const instances = buildInstances({
      library: lib,
      selection: [{ fragnetId: 'F11-CJK', levels: ['L1'], quantities: { L1: { col_surface_m2: 96 } }, crews: { L1: { J1: 4 } } }],
    });
    const { activities } = generateActivities(lib, instances);
    expect(activities.find((a) => a.id === 'F11-CJK:J1@L1')).toMatchObject({ crewsUsed: 4, durationWd: 3 });
  });

  it('creates one instance per level and per labelled instance', () => {
    const inst = buildInstances({
      library: lib,
      selection: [
        { fragnetId: 'F11-CJK', levels: ['L1', 'L2'] },
        { fragnetId: 'F05-FTG', labelled: [{ key: 'FGA', label: 'Footing group A', levelTag: 'L1' }] },
        { fragnetId: 'F01-MOB' },
      ],
    });
    expect(inst.map((i) => [i.fragnetId, i.instanceKey, i.levelId, i.label])).toEqual([
      ['F11-CJK', 'L1', 'L1', 'L1'],
      ['F11-CJK', 'L2', 'L2', 'L2'],
      ['F05-FTG', 'FGA', 'L1', 'Footing group A'],
      ['F01-MOB', 'P', null, 'Project'],
    ]);
  });
});
