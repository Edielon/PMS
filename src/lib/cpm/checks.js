/* PMS — automatic schedule checks (main brief §5).
 *
 * runChecks(acts, opts) has two phases:
 *  - without opts.cpm: pre-CPM checks (errors block the run; warnings never do)
 *  - with opts.cpm (results by id): post-CPM checks that need late dates or float
 * Cycles are reported by computeCPM from the topological sort, not here.
 * Issue = { code, severity: 'error'|'warning', ids, message }.
 */

const nm = (a) => (a && (a.name || a.id)) || '?';
const isInt = (n) => Number.isInteger(n);

export function runChecks(acts, { cpm = null, largeLagWd = 10, materials = [] } = {}) {
  const errors = [];
  const warnings = [];
  const err = (code, ids, message) => errors.push({ code, severity: 'error', ids, message });
  const warn = (code, ids, message) => warnings.push({ code, severity: 'warning', ids, message });
  const byId = Object.fromEntries(acts.map((a) => [a.id, a]));

  if (cpm) {
    for (const m of materials) {
      const r = cpm[m.act];
      if (r && m.required && r.lsDate && m.required > r.lsDate)
        warn('material-after-ls', [m.act], `Material for ${nm(byId[m.act])} is planned to arrive after ${nm(byId[m.act])}'s latest allowable start.`);
    }
    for (const a of acts) {
      const r = cpm[a.id];
      if (r && r.TF != null && r.TF < 0)
        warn('negative-float', [a.id], `${nm(a)} has negative float: the project is forecast to finish late.`);
    }
    return { errors, warnings };
  }

  const hasSucc = new Set();
  for (const a of acts) {
    if (!isInt(a.durationWd) || a.durationWd < 0) err('negative-value', [a.id], `${nm(a)}: Duration/lag cannot be negative. Enter a whole number of working days, 0 or more.`);
    for (const p of a.predecessors || []) {
      const pred = byId[p.activityId];
      if (!pred) {
        err('missing-link', [a.id], `${nm(a)} links to an activity that no longer exists. Remove or change that link.`);
        continue;
      }
      hasSucc.add(pred.id);
      if (p.type !== 'FS' && p.type !== 'SS')
        err('unsupported-link', [a.id], `${nm(pred)} → ${nm(a)}: FF/SF links are not supported. Convert to FS or SS.`);
      const lag = p.lagWd == null ? 0 : p.lagWd;
      if (!isInt(lag) || lag < 0) err('negative-value', [a.id], `${nm(pred)} → ${nm(a)}: Duration/lag cannot be negative. Enter a whole number of working days, 0 or more.`);
      else if (lag > largeLagWd)
        warn('large-lag', [pred.id, a.id], `Long lag on ${nm(pred)} → ${nm(a)} (${lag} working days). Check whether this should be a separate activity.`);
      if (p.type === 'FS' && a.actualStart && (!pred.actualFinish || pred.actualFinish >= a.actualStart))
        warn('out-of-sequence', [pred.id, a.id], `${nm(a)} started before ${nm(pred)} finished, although ${nm(pred)} → ${nm(a)} is finish-to-start.`);
    }
    if (a.quantity > 0 && a.rateUsed > 0 && a.crewsUsed > 0) {
      const lo = Math.ceil(a.quantity / (1.5 * a.rateUsed * a.crewsUsed));
      const hi = Math.ceil(a.quantity / (0.6 * a.rateUsed * a.crewsUsed));
      if (a.durationWd < lo || a.durationWd > hi)
        warn('duration-range', [a.id], `${nm(a)} is much longer/shorter than usual for this type of work (expected ${lo}–${hi} working days).`);
    }
  }

  // Open ends: the first activity with no predecessor is the project start and the
  // last activity with no successor is the project finish (input order); others are warned.
  const starts = acts.filter((a) => !(a.predecessors || []).some((p) => byId[p.activityId]));
  starts.slice(1).forEach((a) => warn('open-start', [a.id], `${nm(a)} has no predecessor. Link it so the schedule shows what it waits for.`));
  const ends = acts.filter((a) => !hasSucc.has(a.id));
  ends.slice(0, -1).forEach((a) => warn('open-end', [a.id], `${nm(a)} has no successor. Delays to ${nm(a)} won't show on the project finish.`));

  return { errors, warnings };
}
