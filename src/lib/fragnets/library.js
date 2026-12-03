/* PMS — fragnet library: import validation (§G2.5), the versioned library store (§G3, design D14),
 * rate edits and review marks. The JSON is data: rates are never changed except through editRate
 * (Hanny / PM) — nothing here invents or adjusts a rate.
 */
import { topoSort } from '../cpm/network.js';
import seedJson from '../../data/pms_fragnets_v0.1.json';

export const LIBRARY_KEY = 'pms-fragnet-library-v1';
const isInt = (n) => Number.isInteger(n);
const isWild = (ref) => typeof ref === 'string' && ref.startsWith('*');
const LINK_TYPES = ['FS', 'SS', 'FF', 'SF'];

export function validateLibrary(json) {
  const errors = [];
  if (!json || !Array.isArray(json.fragnets)) return { ok: false, errors: ['The file has no "fragnets" list. Check that it is a PMS fragnet library JSON file.'] };
  const ids = new Set();
  const codesBy = {};
  for (const f of json.fragnets) {
    if (ids.has(f.id)) errors.push(`Fragnet ${f.id}: the id is used twice (duplicate). Give each fragnet a unique id.`);
    ids.add(f.id);
    const codes = new Set();
    for (const a of f.activities || []) {
      if (codes.has(a.code)) errors.push(`Fragnet ${f.id}: activity code ${a.code} is a duplicate. Codes must be unique within a fragnet.`);
      codes.add(a.code);
    }
    codesBy[f.id] = codes;
    const sample = f.sampleQuantities || {};
    for (const a of f.activities || []) {
      const where = `Fragnet ${f.id}, activity ${a.code}`;
      for (const p of a.predecessors || []) {
        if (!codes.has(p.activity)) errors.push(`${where}: predecessor ${p.activity} is not an activity of this fragnet.`);
        if (!LINK_TYPES.includes(p.type)) errors.push(`${where}: link type ${p.type} is not known. Use FS, SS, FF or SF.`);
        if (!isInt(p.lagWd)) errors.push(`${where}: lag ${p.lagWd} must be a whole number of working days (negative for a lead).`);
      }
      if (a.mode === 'rate') {
        if (!(a.ratePerCrewDay > 0)) errors.push(`${where}: ratePerCrewDay must be greater than 0.`);
        if (!isInt(a.defaultCrews) || a.defaultCrews < 1) errors.push(`${where}: defaultCrews must be a whole number, 1 or more.`);
        if (!a.quantityKey || !(a.quantityKey in sample)) errors.push(`${where}: quantity ${a.quantityKey} has no entry in sampleQuantities.`);
      } else if (a.mode === 'fixed') {
        if (!isInt(a.durationWd) || a.durationWd < 0) errors.push(`${where}: durationWd must be a whole number of working days, 0 or more.`);
      } else errors.push(`${where}: mode must be "rate" or "fixed".`);
    }
    const t = topoSort((f.activities || []).map((a) => ({ id: a.code, predecessors: (a.predecessors || []).map((p) => ({ activityId: p.activity })) })));
    if (t.cycle) errors.push(`Fragnet ${f.id}: activities depend on each other in a loop (cycle): ${t.cycle.join(' → ')}.`);
    if (f.levelChain)
      for (const c of [f.levelChain.from, f.levelChain.to])
        if (!codes.has(c)) errors.push(`Fragnet ${f.id}: levelChain refers to ${c}, which is not an activity of this fragnet.`);
  }
  for (const l of json.suggestedCrossLinks || []) {
    for (const ref of [l.from, l.to]) {
      if (isWild(ref)) continue;
      const [fid, code] = String(ref).split(':');
      if (!codesBy[fid] || !codesBy[fid].has(code)) errors.push(`Cross-link ${l.from} → ${l.to}: ${ref} does not exist in the library.`);
    }
    if (!LINK_TYPES.includes(l.type)) errors.push(`Cross-link ${l.from} → ${l.to}: link type ${l.type} is not known. Use FS, SS, FF or SF.`);
    if (!isInt(l.lagWd)) errors.push(`Cross-link ${l.from} → ${l.to}: lag must be a whole number of working days (negative for a lead).`);
  }
  return { ok: errors.length === 0, errors };
}

export function libraryFromJson(json, importedAt = json.date || null) {
  const v = json.version;
  return {
    name: json.name,
    status: json.status,
    units: json.units,
    rangeCheckRule: json.rangeCheckRule,
    current: v,
    versions: [{ version: v, importedAt, status: 'draft', note: 'Imported from the library file' }],
    fragnets: json.fragnets.map((f) => ({
      ...JSON.parse(JSON.stringify(f)),
      libraryVersion: v,
      reviewed: false,
      reviewedBy: null,
      reviewedAt: null,
    })),
    crossLinks: JSON.parse(JSON.stringify(json.suggestedCrossLinks || [])),
  };
}

const nextVersion = (lib) => `${lib.versions[0].version}.${lib.versions.length}`;

/** Change a rate or default crews (Hanny / PM). Returns a new library with a new version. */
export function editRate(lib, fragnetId, code, patch, by, at = null) {
  const version = nextVersion(lib);
  const allowed = {};
  if (patch.ratePerCrewDay != null) allowed.ratePerCrewDay = Number(patch.ratePerCrewDay);
  if (patch.defaultCrews != null) allowed.defaultCrews = Number(patch.defaultCrews);
  if (patch.durationWd != null) allowed.durationWd = Number(patch.durationWd);
  return {
    ...lib,
    current: version,
    versions: [...lib.versions, { version, importedAt: at, status: 'draft', note: `${by} changed ${fragnetId}:${code} ${JSON.stringify(allowed)}` }],
    fragnets: lib.fragnets.map((f) =>
      f.id !== fragnetId
        ? f
        : {
            ...f,
            libraryVersion: version,
            activities: f.activities.map((a) => (a.code === code ? { ...a, ...allowed, userEdited: true } : a)),
          },
    ),
  };
}

export function markReviewed(lib, fragnetId, by, at) {
  return {
    ...lib,
    fragnets: lib.fragnets.map((f) => (f.id === fragnetId ? { ...f, reviewed: true, reviewedBy: by, reviewedAt: at } : f)),
  };
}

export function seedLibrary() {
  return libraryFromJson(seedJson);
}

/** Browser storage, separate from the demo data so "Reset demo data" keeps Hanny's reviews (D14). */
export function loadLibrary() {
  try {
    const raw = window.localStorage.getItem(LIBRARY_KEY);
    if (raw) {
      const lib = JSON.parse(raw);
      if (lib && Array.isArray(lib.fragnets)) return lib;
    }
  } catch (e) {
    /* storage unavailable: fall back to the seed */
  }
  return seedLibrary();
}

export function saveLibrary(lib) {
  try {
    window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(lib));
    return true;
  } catch (e) {
    return false;
  }
}

export function resetLibrary() {
  try {
    window.localStorage.removeItem(LIBRARY_KEY);
  } catch (e) {
    /* ignore */
  }
  return seedLibrary();
}
