/* PMS — fragnet schedule generator core (generator brief §G4.1–G4.2).
 * The generator only produces activities and links; dates come from the CPM engine.
 */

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
    else if (f.repeatPer === 'level') for (const lv of s.levels || []) out.push(mk(lv, lv, lv));
    else for (const l of s.labelled || []) out.push(mk(l.key, l.levelTag || null, l.label || l.key));
  }
  return out;
}

export const actId = (fragnetId, code, instanceKey) => `${fragnetId}:${code}@${instanceKey}`;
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
      if (a.mode === 'rate') {
        const raw = inst.quantities[a.quantityKey];
        const crews = inst.crews[a.code] != null ? Number(inst.crews[a.code]) : a.defaultCrews;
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
