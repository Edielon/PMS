/* PMS — MS Project templates in the fragnet library (templates design §7.5, D13, D14).
 * importTemplates and reReadTemplates are pure: they return a new library and a report, so the
 * screen can show the report and save only when the user confirms. The original file text is kept
 * in lib.templateFiles so the mapping rules can be re-run without a re-upload.
 */
import { parseMspdi } from '../msproject/mspdi.js';
import { toPieces } from '../msproject/toPieces.js';
import { crossLinkId } from './links.js';

export const SCOPES = ['same level', 'next level up', 'ground level', 'all instances'];
export const REPEATS = ['project', 'level', 'level or area'];
export const isTemplate = (f) => !!(f && f.source && f.source.kind === 'msproject');
const fromFile = (file) => (f) => isTemplate(f) && f.source.file === file;
const nextVersion = (lib) => `${lib.versions[0].version}.${lib.versions.length}`;

function countLinks(pieces, crossLinks) {
  const out = { FS: 0, SS: 0, FF: 0, SF: 0 };
  for (const p of pieces) for (const a of p.activities) for (const l of a.predecessors) out[l.type] = (out[l.type] || 0) + 1;
  for (const l of crossLinks) out[l.type] = (out[l.type] || 0) + 1;
  return out;
}

/** Merge one file's pieces into the library, keeping the user's edits (D14). Returns { lib, report }. */
function mergeFile(lib, fileName, res, version) {
  const olds = lib.fragnets.filter(fromFile(fileName));
  const others = lib.fragnets.filter((f) => !fromFile(fileName)(f));
  const taken = new Set(others.map((f) => f.id));
  const rename = {};
  const removed = [];
  const dropped = [];
  const replaced = [];
  const pieces = res.pieces.map((p) => {
    const old = olds.find((o) => o.source.pieceKey === p.source.pieceKey);
    let id = old ? old.id : p.id;
    for (let n = 2; !old && taken.has(id); n++) id = `${p.id.slice(0, 21)}-${n}`;
    taken.add(id);
    rename[p.id] = id;
    const codes = new Set(p.activities.map((a) => a.code));
    if (!old) return { ...p, id, libraryVersion: version, reviewed: false, reviewedBy: null, reviewedAt: null };
    replaced.push(id);
    for (const a of old.activities) if (!codes.has(a.code)) removed.push({ piece: id, code: a.code, name: a.name });
    let levelChain = old.levelChain;
    if (levelChain && !(codes.has(levelChain.from) && codes.has(levelChain.to))) {
      dropped.push(`${id}: level chain ${levelChain.from} → ${levelChain.to} (an activity was removed)`);
      levelChain = null;
    }
    return {
      ...p,
      id,
      repeatPer: old.repeatPer,
      levelChain,
      reviewed: old.reviewed,
      reviewedBy: old.reviewedBy,
      reviewedAt: old.reviewedAt,
      libraryVersion: version,
      activities: p.activities.map((a) => {
        const o = old.activities.find((x) => x.code === a.code);
        return o && o.userEdited ? { ...a, durationWd: o.durationWd, userEdited: true } : a;
      }),
    };
  });
  const keys = new Set(res.pieces.map((p) => p.source.pieceKey));
  const removedPieces = olds.filter((o) => !keys.has(o.source.pieceKey)).map((o) => o.id);
  const ref = (r) => {
    const [fid, code] = r.split(':');
    return `${rename[fid] || fid}:${code}`;
  };
  const oldLinks = lib.crossLinks.filter((l) => l.source === 'msproject' && l.file === fileName);
  const crossLinks = res.crossLinks.map((l) => {
    const n = { ...l, from: ref(l.from), to: ref(l.to) };
    const o = oldLinks.find((x) => crossLinkId(x) === crossLinkId(n));
    return o ? { ...n, scope: o.scope } : n;
  });
  const newIds = new Set(crossLinks.map(crossLinkId));
  for (const o of oldLinks) if (!newIds.has(crossLinkId(o))) dropped.push(`cross-link ${o.from} → ${o.to}`);
  const removedIds = new Set(removedPieces);
  // Links from other files or the draft fragnets that pointed into removed pieces are dropped too.
  const keepOther = lib.crossLinks.filter((l) => {
    if (l.source === 'msproject' && l.file === fileName) return false;
    const gone = [l.from, l.to].some((r) => removedIds.has(String(r).split(':')[0]));
    if (gone) dropped.push(`cross-link ${l.from} → ${l.to}`);
    return !gone;
  });
  // Keep the library order: replaced pieces stay where they were; new ones go at the end.
  const fragnets = [];
  for (const f of lib.fragnets) {
    if (!fromFile(fileName)(f)) fragnets.push(f);
    else {
      const p = pieces.find((x) => x.id === f.id);
      if (p) fragnets.push(p);
    }
  }
  for (const p of pieces) if (!fragnets.includes(p)) fragnets.push(p);
  return {
    lib: { ...lib, fragnets, crossLinks: [...keepOther, ...crossLinks] },
    report: {
      fileName,
      pieces: pieces.map((p) => ({ id: p.id, name: p.name, activities: p.activities.length, replaced: replaced.includes(p.id) })),
      activityCount: pieces.reduce((n, p) => n + p.activities.length, 0),
      links: countLinks(pieces, crossLinks),
      crossLinks: crossLinks.length,
      removed,
      removedPieces,
      dropped,
      issues: res.issues,
    },
  };
}

/** Import one MS Project XML file. Returns { ok, lib, report } or { ok: false, errors }. */
export function importTemplates(lib, { fileName, text }, { by = '', at = null } = {}) {
  const parsed = parseMspdi(text);
  if (!parsed.ok) return { ok: false, errors: parsed.issues.map((i) => i.message) };
  const res = toPieces(parsed, { fileName });
  if (!res.pieces.length) return { ok: false, errors: ['No activities could be imported from this file. Check the report in MS Project: are all tasks inactive?'] };
  const version = nextVersion(lib);
  const m = mergeFile(lib, fileName, res, version);
  return {
    ok: true,
    lib: {
      ...m.lib,
      current: version,
      templateFiles: { ...(lib.templateFiles || {}), [fileName]: { text, importedAt: at, by } },
      versions: [...lib.versions, { version, importedAt: at, status: 'draft', note: `${by} imported MS Project template ${fileName}` }],
    },
    report: m.report,
  };
}

/** Re-run the mapping rules on every stored template file (no re-upload). Returns { lib, reports }. */
export function reReadTemplates(lib, { by = '', at = null } = {}) {
  const files = Object.keys(lib.templateFiles || {});
  if (!files.length) return { lib, reports: [] };
  const version = nextVersion(lib);
  let next = lib;
  const reports = [];
  for (const fileName of files) {
    const parsed = parseMspdi(lib.templateFiles[fileName].text);
    if (!parsed.ok) {
      reports.push({ fileName, errors: parsed.issues.map((i) => i.message) });
      continue;
    }
    const m = mergeFile(next, fileName, toPieces(parsed, { fileName }), version);
    next = m.lib;
    reports.push(m.report);
  }
  return {
    lib: { ...next, current: version, versions: [...lib.versions, { version, importedAt: at, status: 'draft', note: `${by} re-read ${files.length} stored MS Project template(s)` }] },
    reports,
  };
}

/** Repeats per and level chain for one piece. Returns { ok, lib } or { ok: false, error }. */
export function setPieceOptions(lib, fid, { repeatPer, levelChain }, { by = '', at = null } = {}) {
  const f = lib.fragnets.find((x) => x.id === fid);
  if (!f) return { ok: false, error: `${fid} is not in the library.` };
  if (!REPEATS.includes(repeatPer)) return { ok: false, error: `Choose how ${f.name} repeats: ${REPEATS.join(', ')}.` };
  if (levelChain) {
    const codes = new Set(f.activities.map((a) => a.code));
    if (!codes.has(levelChain.from) || !codes.has(levelChain.to)) return { ok: false, error: 'Pick both level-chain activities from this piece.' };
    if (repeatPer === 'project') return { ok: false, error: 'A level chain needs the piece to repeat per level. Change "Repeats per" first.' };
    if (!['FS', 'SS', 'FF', 'SF'].includes(levelChain.type) || !Number.isInteger(Number(levelChain.lagWd)))
      return { ok: false, error: 'Enter the level-chain lag as a whole number of working days.' };
  }
  const version = nextVersion(lib);
  return {
    ok: true,
    lib: {
      ...lib,
      current: version,
      versions: [...lib.versions, { version, importedAt: at, status: 'draft', note: `${by} set ${fid} to repeat per ${repeatPer}${levelChain ? `, level chain ${levelChain.from} → ${levelChain.to}` : ''}` }],
      fragnets: lib.fragnets.map((x) =>
        x.id === fid ? { ...x, repeatPer, levelChain: levelChain ? { ...levelChain, lagWd: Number(levelChain.lagWd) } : null, libraryVersion: version } : x,
      ),
    },
  };
}

/** Scope of one suggested cross-link (D13). */
export function setCrossLinkScope(lib, linkId, scope) {
  if (!SCOPES.includes(scope)) return lib;
  return { ...lib, crossLinks: lib.crossLinks.map((l) => (crossLinkId(l) === linkId ? { ...l, scope } : l)) };
}
