/* PMS — Critical Path Method engine (main brief §3).
 *
 * CONVENTION: integer working-day index, day 0 = project start (see calendar.js).
 * ES/EF are the start/end of the index: ES = 0 and duration 3 means EF = 3, and
 * the activity occupies working days 1–3. Dates are produced only at the end.
 *
 * Links: FS candidate ES = EF(pred) + lag; SS candidate ES = ES(pred) + lag.
 * Backward pass: FS candidate LF = LS(succ) − lag; SS candidate LS = LS(succ) − lag
 * (so LF = that LS + duration). Every LF is also capped at the anchor finish, so an
 * activity whose successors are all SS can never finish after the project.
 *
 * Pure function: no React, no storage.
 */
import { topoSort, successorsOf } from './network.js';
import { dateAt, finishDate } from './calendar.js';
import { runChecks } from './checks.js';

export function computeCPM({
  activities,
  calendar,
  projectStart,
  dataDate = null,
  targetFinish = null,
  nearCriticalWd = 5,
  checks = {},
}) {
  const acts = activities;
  const pre = runChecks(acts, checks);
  const errors = [...pre.errors];
  const warnings = [...pre.warnings];
  const { order, cycle } = topoSort(acts);
  if (cycle && !errors.some((e) => e.code === 'cycle'))
    errors.unshift({
      code: 'cycle',
      severity: 'error',
      ids: cycle.slice(0, -1),
      message: `These activities depend on each other in a loop: ${cycle.join(' → ')}. Remove one link.`,
    });
  const fail = { ok: false, results: {}, finish: 0, finishDate: null, anchor: 'computed', criticalPath: [], errors, warnings };
  if (errors.length) return fail;

  const byId = Object.fromEntries(acts.map((a) => [a.id, a]));
  const succ = successorsOf(acts);
  const R = {};

  // Forward pass
  for (const id of order) {
    const a = byId[id];
    const dur = a.durationWd;
    let ES = 0;
    for (const p of a.predecessors || []) {
      const q = R[p.activityId];
      if (!q) continue;
      ES = Math.max(ES, (p.type === 'SS' ? q.ES : q.EF) + (p.lagWd || 0));
    }
    R[id] = { ES, EF: ES + dur, dur };
  }
  const finish = order.reduce((m, id) => Math.max(m, R[id].EF), 0);
  const anchor = 'computed';
  const anchorFinish = finish;

  // Backward pass
  for (const id of [...order].reverse()) {
    const r = R[id];
    let LF = anchorFinish;
    for (const s of succ[id]) {
      const t = R[s.id];
      LF = Math.min(LF, s.type === 'SS' ? t.LS - s.lagWd + r.dur : t.LS - s.lagWd);
    }
    r.LF = LF;
    r.LS = LF - r.dur;
  }

  // Floats, flags, dates
  const results = {};
  for (const id of order) {
    const r = R[id];
    const TF = r.LS - r.ES;
    let FF = succ[id].length ? Infinity : anchorFinish - r.EF;
    for (const s of succ[id]) {
      const t = R[s.id];
      FF = Math.min(FF, s.type === 'SS' ? t.ES - s.lagWd - r.ES : t.ES - s.lagWd - r.EF);
    }
    results[id] = {
      ES: r.ES,
      EF: r.EF,
      LS: r.LS,
      LF: r.LF,
      TF,
      FF,
      isCritical: TF <= 0,
      isNearCritical: TF > 0 && TF <= nearCriticalWd,
      esDate: dateAt(calendar, projectStart, r.ES),
      efDate: finishDate(calendar, projectStart, r.EF, r.dur),
      lsDate: dateAt(calendar, projectStart, r.LS),
      lfDate: finishDate(calendar, projectStart, r.LF, r.dur),
      remainingWd: r.dur,
    };
  }

  return {
    ok: true,
    results,
    finish,
    finishDate: order.length ? finishDate(calendar, projectStart, finish, finish) : null,
    anchor,
    criticalPath: criticalPathOf(order, results, byId),
    errors,
    warnings,
  };
}

/** Critical activities in topological order, keeping only those on a chain of critical links from a critical start. */
function criticalPathOf(order, results, byId) {
  const on = new Set();
  for (const id of order) {
    if (!results[id].isCritical) continue;
    const critPreds = (byId[id].predecessors || []).filter((p) => results[p.activityId] && results[p.activityId].isCritical);
    if (!critPreds.length || critPreds.some((p) => on.has(p.activityId))) on.add(id);
  }
  return order.filter((id) => on.has(id));
}
