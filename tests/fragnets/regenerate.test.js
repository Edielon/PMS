import { describe, it, expect } from 'vitest';
import { validateSelection, planRegeneration, rangeWarning } from '../../src/lib/fragnets/regenerate.js';

const gen = (id, durationWd, extra = {}) => ({ id, durationWd, predecessors: [], generated: true, ...extra });

describe('planRegeneration (§G4.6)', () => {
  const existing = [gen('X:A@L1', 5), gen('X:B@L1', 3, { userEdited: true }), gen('X:C@L1', 2)];
  const fresh = [gen('X:A@L1', 6), gen('X:B@L1', 4), gen('X:D@L1', 1)];

  it('never overwrites user-edited activities', () => {
    const p = planRegeneration(existing, fresh, { baselined: false });
    expect(p.keep.map((a) => a.id)).toEqual(['X:B@L1']);
    expect(p.update.map((a) => a.id)).toEqual(['X:A@L1']);
    expect(p.add.map((a) => a.id)).toEqual(['X:D@L1']);
    expect(p.remove.map((a) => a.id)).toEqual(['X:C@L1']);
    expect(p.blocked).toEqual([]);
  });

  it('only adds after the baseline is approved', () => {
    const p = planRegeneration(existing, fresh, { baselined: true });
    expect(p.add.map((a) => a.id)).toEqual(['X:D@L1']);
    expect(p.update).toEqual([]);
    expect(p.remove).toEqual([]);
    expect(p.blocked.map((a) => a.id).sort()).toEqual(['X:A@L1', 'X:C@L1']);
  });

  it('leaves unchanged activities alone', () => {
    const p = planRegeneration([gen('X:A@L1', 5)], [gen('X:A@L1', 5)], { baselined: false });
    expect(p.update).toEqual([]);
    expect(p.keep.map((a) => a.id)).toEqual(['X:A@L1']);
  });
});

describe('rangeWarning (rangeCheckRule 0.6×–1.5×)', () => {
  it('flags rates outside the range', () => {
    expect(rangeWarning(4.7, 8)).toBe(true);
    expect(rangeWarning(6, 8)).toBe(false);
    expect(rangeWarning(4.8, 8)).toBe(false);
    expect(rangeWarning(12, 8)).toBe(false);
    expect(rangeWarning(12.1, 8)).toBe(true);
  });
});

describe('validateSelection', () => {
  const sel = (quantities, crews = {}) => [{ fragnetId: 'F11-CJK', levels: ['L1'], quantities: { L1: quantities }, crews: { L1: crews } }];
  it('accepts blank and zero quantities (they become milestones)', () => {
    expect(validateSelection({ levels: ['L1'], selection: sel({ col_surface_m2: '', jacket_rebar_kg: 0 }) })).toEqual([]);
  });
  it('refuses negative and non-numeric quantities', () => {
    const e1 = validateSelection({ levels: ['L1'], selection: sel({ col_surface_m2: -1 }) });
    expect(e1.join('\n')).toMatch(/col_surface_m2.*0 or more/);
    const e2 = validateSelection({ levels: ['L1'], selection: sel({ col_surface_m2: 'abc' }) });
    expect(e2.join('\n')).toMatch(/col_surface_m2.*number/);
  });
  it('refuses crews that are not whole numbers of 1 or more', () => {
    expect(validateSelection({ levels: ['L1'], selection: sel({}, { J1: 1.5 }) }).join('\n')).toMatch(/J1.*whole number/);
    expect(validateSelection({ levels: ['L1'], selection: sel({}, { J1: 0 }) }).join('\n')).toMatch(/J1.*whole number/);
  });
  it('refuses duplicate or empty level codes', () => {
    expect(validateSelection({ levels: ['L1', 'L1'], selection: [] }).join('\n')).toMatch(/L1.*more than once/);
    expect(validateSelection({ levels: ['L1', ' '], selection: [] }).join('\n')).toMatch(/empty/);
  });
  it('refuses a level that is not in the level list', () => {
    expect(validateSelection({ levels: ['L1'], selection: [{ fragnetId: 'F11-CJK', levels: ['L9'] }] }).join('\n')).toMatch(/L9/);
  });
});
