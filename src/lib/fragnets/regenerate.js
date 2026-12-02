/* PMS — regeneration rules (§G4.6), rate range check (rangeCheckRule) and wizard input validation. */

const sameShape = (a, b) =>
  a.durationWd === b.durationWd && JSON.stringify(a.predecessors || []) === JSON.stringify(b.predecessors || []) && a.name === b.name;

/**
 * Compare existing generated activities with a fresh generation.
 * User-edited activities are always kept. After the baseline, only additions are allowed:
 * changes and removals go to `blocked` (shown in the diff, never applied).
 */
export function planRegeneration(existingActs, generated, { baselined }) {
  const plan = { add: [], update: [], keep: [], remove: [], blocked: [] };
  const old = Object.fromEntries(existingActs.filter((a) => a.generated).map((a) => [a.id, a]));
  const fresh = new Set(generated.map((a) => a.id));
  for (const g of generated) {
    const o = old[g.id];
    if (!o) plan.add.push(g);
    else if (o.userEdited || sameShape(o, g)) plan.keep.push(o);
    else if (baselined) plan.blocked.push(o);
    else plan.update.push(g);
  }
  for (const o of Object.values(old))
    if (!fresh.has(o.id)) {
      if (o.userEdited) plan.keep.push(o);
      else if (baselined) plan.blocked.push(o);
      else plan.remove.push(o);
    }
  return plan;
}

/** True when a rate is outside 0.6×–1.5× of the library rate. */
export function rangeWarning(rate, libraryRate) {
  const r = Number(rate);
  return r < 0.6 * libraryRate - 1e-9 || r > 1.5 * libraryRate + 1e-9;
}

const blank = (v) => v === undefined || v === null || String(v).trim() === '';

/** Wizard input checks. Returns messages that say how to fix each problem (empty = ok). */
export function validateSelection({ levels = [], selection = [] }) {
  const errors = [];
  const seen = new Set();
  for (const lv of levels) {
    if (!String(lv).trim()) errors.push('A level code is empty. Give every level a short code such as GF, L2 or ROOF.');
    else if (seen.has(lv)) errors.push(`Level ${lv} is listed more than once. Give each level a unique code.`);
    seen.add(lv);
  }
  for (const s of selection) {
    for (const lv of s.levels || [])
      if (!levels.includes(lv)) errors.push(`${s.fragnetId}: level ${lv} is not in the project's level list. Add it in step 1 or untick it.`);
    for (const [key, q] of Object.entries(s.quantities || {}))
      for (const [qk, v] of Object.entries(q || {})) {
        if (blank(v)) continue;
        const n = Number(v);
        if (!Number.isFinite(n)) errors.push(`${s.fragnetId} @ ${key}: ${qk} must be a number. Enter digits only, or leave it blank.`);
        else if (n < 0) errors.push(`${s.fragnetId} @ ${key}: ${qk} must be 0 or more. Leave it blank or 0 if the work does not apply.`);
      }
    for (const [key, c] of Object.entries(s.crews || {}))
      for (const [code, v] of Object.entries(c || {})) {
        if (blank(v)) continue;
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1) errors.push(`${s.fragnetId} @ ${key}: crews for ${code} must be a whole number, 1 or more.`);
      }
  }
  return errors;
}
