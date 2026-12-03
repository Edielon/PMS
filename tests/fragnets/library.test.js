import { describe, it, expect } from 'vitest';
import seedJson from '../../src/data/pms_fragnets_v0.1.json';
import { validateLibrary, libraryFromJson, editRate, markReviewed } from '../../src/lib/fragnets/library.js';

const copy = () => JSON.parse(JSON.stringify(seedJson));
const frag = (j, id) => j.fragnets.find((f) => f.id === id);
const act = (j, id, code) => frag(j, id).activities.find((a) => a.code === code);

describe('validateLibrary (§G2.5, §G8.1)', () => {
  it('accepts the v0.1 file', () => {
    const r = validateLibrary(seedJson);
    expect(r).toEqual({ ok: true, errors: [] });
  });

  it('counts 30 fragnets, 152 activities and 23 cross-links', () => {
    const lib = libraryFromJson(seedJson);
    expect(lib.fragnets.length).toBe(30);
    expect(lib.fragnets.reduce((n, f) => n + f.activities.length, 0)).toBe(152);
    expect(lib.crossLinks.length).toBe(23);
    expect(lib.fragnets.every((f) => f.reviewed === false && f.libraryVersion === '0.1-draft')).toBe(true);
    expect(lib.current).toBe('0.1-draft');
    expect(lib.status).toMatch(/DRAFT/);
  });

  const broken = [
    ['a duplicate code', (j) => act(j, 'F11-CJK', 'J2').code = 'J1', /F11-CJK.*J1.*duplicate|duplicate.*J1/i],
    ['an unknown predecessor', (j) => act(j, 'F11-CJK', 'J4').predecessors.push({ activity: 'J99', type: 'FS', lagWd: 0 }), /J99/],
    ['an unknown link type', (j) => act(j, 'F11-CJK', 'J4').predecessors[0].type = 'XX', /F11-CJK.*J4.*XX/],
    ['a lag that is not a whole number', (j) => act(j, 'F11-CJK', 'J7').predecessors[0].lagWd = 1.5, /F11-CJK.*J7.*lag/i],
    ['a missing sample quantity', (j) => delete frag(j, 'F11-CJK').sampleQuantities.jacket_rebar_kg, /jacket_rebar_kg/],
    ['a cycle', (j) => act(j, 'F11-CJK', 'J1').predecessors.push({ activity: 'J2', type: 'FS', lagWd: 0 }), /F11-CJK.*loop|cycle/i],
  ];
  for (const [name, breakIt, msg] of broken)
    it(`refuses ${name}`, () => {
      const j = copy();
      breakIt(j);
      const r = validateLibrary(j);
      expect(r.ok).toBe(false);
      expect(r.errors.join('\n')).toMatch(msg);
    });

  it('refuses a cross-link to a missing activity', () => {
    const j = copy();
    j.suggestedCrossLinks[1].to = 'F11-CJK:J42';
    expect(validateLibrary(j).errors.join('\n')).toMatch(/F11-CJK:J42/);
  });
});

describe('library edits', () => {
  it('editRate creates a new version and records the change', () => {
    const lib = libraryFromJson(seedJson);
    const next = editRate(lib, 'F11-CJK', 'J1', { ratePerCrewDay: 4 }, 'PM');
    expect(next.current).toBe('0.1-draft.1');
    expect(next.versions.length).toBe(2);
    const f = next.fragnets.find((x) => x.id === 'F11-CJK');
    expect(f.activities.find((a) => a.code === 'J1').ratePerCrewDay).toBe(4);
    expect(f.libraryVersion).toBe('0.1-draft.1');
    expect(lib.fragnets.find((x) => x.id === 'F11-CJK').activities[0].ratePerCrewDay).toBe(8);
    expect(next.fragnets.find((x) => x.id === 'F13-EPX')).toEqual(lib.fragnets.find((x) => x.id === 'F13-EPX'));
  });

  it('markReviewed records who and when', () => {
    const next = markReviewed(libraryFromJson(seedJson), 'F11-CJK', 'Hanny', '2026-12-02');
    expect(next.fragnets.find((x) => x.id === 'F11-CJK')).toMatchObject({ reviewed: true, reviewedBy: 'Hanny', reviewedAt: '2026-12-02' });
  });
});
