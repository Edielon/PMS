/* PMS — fragnet schedule generator core (generator brief §G4.1–G4.2).
 * The generator only produces activities and links; dates come from the CPM engine.
 */
import { chainLinks, crossLinks } from './links.js';

/** §G4.1: instances from the user's selection. */
export function buildInstances({ library, selection }) {
  const out = [];
  for (const s of selection) {
    const f = library.fragnets.find((x) => x.id === s.fragnetId);
    if (!f) continue;
    const q = s.quantities || {};
    const c = s.crews || {};
    const w = s.wetArea || {};
    const mk = (instanceKey, levelId, label) => ({
      instanceKey,
      fragnetId: f.id,
      levelId,
      label,
      quantities: { ...(q[instanceKey] || {}) },
      crews: { ...(c[instanceKey] || {}) },
      wetArea: !!w[instanceKey],
    });
    if (f.repeatPer === 'project') out.push(mk('P', null, 'Project'));
    else {
      // 'level' takes levels; 'level or area' takes levels and/or labelled areas; the rest take labelled instances.
      if (f.repeatPer.includes('level')) for (const lv of s.levels || []) out.push(mk(lv, lv, lv));
      if (f.repeatPer !== 'level') for (const l of s.labelled || []) out.push(mk(l.key, l.levelTag || null, l.label || l.key));
    }
  }
  return out;
}

export const actId = (fragnetId, code, instanceKey) => `${fragnetId}:${code}@${instanceKey}`;

/**
 * Full generation (§G4.1–G4.5): instances, activities, internal links, level chains,
 * scoped cross-links and wildcards, merged into each activity's predecessors, plus a report.
 */
export function generate({ library, levels = [], selection, crossLinkOff = [] }) {
  const instances = buildInstances({ library, selection });
  const { activities, notApplicable } = generateActivities(library, instances);
  const byId = Object.fromEntries(activities.map((a) => [a.id, a]));
  const internal = activities.reduce((n, a) => n + a.predecessors.length, 0);
  const add = (links) => {
    let n = 0;
    for (const l of links) {
      const t = byId[l.to];
      if (!t || !byId[l.from] || t.predecessors.some((p) => p.activityId === l.from)) continue;
      t.predecessors.push({ activityId: l.from, type: l.type, lagWd: l.lagWd });
      n++;
    }
    return n;
  };
  const chain = add(chainLinks(library, instances, levels));
  const cx = crossLinks(library, instances, levels, crossLinkOff);
  const cross = add(cx.links);
  const wildcard = add(cx.wildcard);
  return {
    activities,
    instances,
    report: {
      instances: instances.map((i) => ({ instanceKey: i.instanceKey, fragnetId: i.fragnetId, label: i.label })),
      activityCount: activities.length,
      linkCounts: { internal, chain, cross, wildcard },
      skipped: cx.skipped,
      notApplicable,
      // Draft = an unreviewed draft fragnet is used. MS Project pieces carry Hanny's own durations (D16).
      draft: instances.some((i) => {
        const f = library.fragnets.find((x) => x.id === i.fragnetId);
        return !f.reviewed && !(f.source && f.source.kind === 'msproject');
      }),
    },
  };
}
const blank = (v) => v === undefined || v === null || String(v).trim() === '';

/** §G4.2: activities, durations and internal links for each instance. */
export function generateActivities(library, instances) {
  const activities = [];
  const notApplicable = [];
  for (const inst of instances) {
    const f = library.fragnets.find((x) => x.id === inst.fragnetId);
    for (const a of f.activities) {
      const id = actId(f.id, a.code, inst.instanceKey);
      const base = {
        id,
        name: `${a.name} — ${inst.label}`,
        wbsGroup: f.name,
        sourceFragnetId: f.id,
        sourceCode: a.code,
        instanceKey: inst.instanceKey,
        levelId: inst.levelId,
        libraryVersion: f.libraryVersion,
        generated: true,
        userEdited: false,
        predecessors: (a.predecessors || []).map((p) => ({ activityId: actId(f.id, p.activity, inst.instanceKey), type: p.type, lagWd: p.lagWd })),
      };
      // MS Project pieces: the constraint stays a working-day offset here; createGeneratedProject dates it (D11).
      if (a.constraint) base.constraintOffset = { ...a.constraint };
      if (a.customFields && Object.keys(a.customFields).length) base.customFields = { ...a.customFields };
      if (a.group) base.group = a.group;
      if (a.mode === 'rate') {
        const raw = inst.quantities[a.quantityKey];
        const crews = blank(inst.crews[a.code]) ? a.defaultCrews : Number(inst.crews[a.code]);
        const qty = blank(raw) ? 0 : Number(raw);
        const durationWd = qty > 0 ? Math.max(1, Math.ceil(qty / (a.ratePerCrewDay * crews))) : 0;
        if (!(qty > 0)) notApplicable.push(id);
        activities.push({ ...base, durationWd, quantity: qty, unit: a.unit, crewsUsed: crews, rateUsed: a.ratePerCrewDay, crew: a.crew, quantityKey: a.quantityKey });
      } else {
        activities.push({ ...base, durationWd: a.durationWd, basis: a.basis || '' });
      }
    }
  }
  return { activities, notApplicable };
}
