/* PMS — keep planned dates (ps/pf) consistent with the engine (design D16).
 * ps/pf are the baseline planned dates. Activities not yet in a baseline take their
 * planned dates from the no-progress CPM run; approving a baseline rewrites all of them.
 * Both functions mutate db (call them inside update(d => …)).
 */
import { projectCPM } from './migrate.js';
import { snapshotBaseline } from './baseline.js';

export function syncPlannedDates(db, pid) {
  const plan = projectCPM(db, pid);
  if (!plan.ok) return false;
  const p = db.projects.find((x) => x.id === pid);
  const inBase = (p.baseline && p.baseline.cpm && p.baseline.cpm.acts) || {};
  for (const a of db.activities)
    if (a.pid === pid && !inBase[a.id] && plan.results[a.id]) {
      a.ps = plan.results[a.id].esDate;
      a.pf = plan.results[a.id].efDate;
    }
  return true;
}

export function approveBaseline(db, pid, { date, by, rd = null }) {
  // Snapshot the current run (design D11): with progress at the reporting date, so approving shows no slip.
  const plan = projectCPM(db, pid, { dataDate: rd });
  if (!plan.ok) return false;
  const p = db.projects.find((x) => x.id === pid);
  const acts = {};
  for (const a of db.activities)
    if (a.pid === pid && plan.results[a.id]) {
      a.ps = plan.results[a.id].esDate;
      a.pf = plan.results[a.id].efDate;
      acts[a.id] = { ps: a.ps, pf: a.pf };
    }
  p.baseline = { date, by, acts, cpm: snapshotBaseline(plan) };
  p.lastValidCpm = null;
  return true;
}

/** Predecessor list as text, e.g. "A-010 FS+0; A-011 SS+2" (main brief §6.5 form). */
/** "A-1 FS+2"; a lead shows as "A-1 FS-2". */
export const lagText = (lag) => (Number(lag) < 0 ? `${Number(lag)}` : `+${Number(lag) || 0}`);
export const predText = (preds = []) => preds.map((p) => `${p.activityId} ${p.type}${lagText(p.lagWd)}`).join('; ');
