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
import { dateAt, finishDate, indexOf } from './calendar.js';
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
  const idx = (iso) => indexOf(calendar, projectStart, iso);
  // Data date = first day of remaining work (design D12). Before the project start it has no effect.
  const dd = dataDate ? Math.max(0, idx(dataDate)) : 0;
  const R = {};

  // Forward pass. Completed activities keep their actual dates. In-progress activities
  // keep their actual start; their remaining work starts at the data date or later
  // (retained logic: unfinished predecessors still hold it back). Not-started work
  // cannot start before the data date.
  for (const id of order) {
    const a = byId[id];
    const dur = a.durationWd;
    let logic = 0;
    for (const p of a.predecessors || []) {
      const q = R[p.activityId];
      if (!q) continue;
      logic = Math.max(logic, (p.type === 'SS' ? q.ES : q.EF) + (p.lagWd || 0));
    }
    if (dataDate && a.actualStart && a.actualFinish) {
      const ES = idx(a.actualStart);
      R[id] = { ES, EF: Math.max(ES, idx(a.actualFinish) + 1), dur, state: 'done' };
    } else if (dataDate && a.actualStart) {
      const rem = Math.ceil(dur * (1 - (a.percentComplete || 0) / 100));
      const remStart = Math.max(dd, logic);
      R[id] = { ES: idx(a.actualStart), EF: remStart + rem, dur, rem, state: 'active' };
    } else {
      const ES = Math.max(logic, dd);
      R[id] = { ES, EF: ES + dur, dur, rem: dur, state: 'todo' };
    }
  }
  const finish = order.reduce((m, id) => Math.max(m, R[id].EF), 0);
  const anchor = targetFinish ? 'target' : 'computed';
  const anchorFinish = targetFinish ? idx(targetFinish) + 1 : finish;

  // Backward pass. Every LF is capped at the anchor finish. Started activities ignore
  // SS successors (their start has already happened).
  for (const id of [...order].reverse()) {
    const r = R[id];
    let LF = anchorFinish;
    for (const s of succ[id]) {
      const t = R[s.id];
      if (s.type === 'SS') {
        if (r.state === 'todo') LF = Math.min(LF, t.LS - s.lagWd + r.dur);
      } else LF = Math.min(LF, t.LS - s.lagWd);
    }
    if (r.state === 'done') {
      r.LF = r.EF;
      r.LS = r.ES;
    } else {
      r.LF = LF;
      r.LS = LF - r.rem;
    }
  }

  // Floats, flags, dates. TF = LF − EF (equal to LS − ES before progress).
  const results = {};
  for (const id of order) {
    const r = R[id];
    const done = r.state === 'done';
    const TF = done ? null : r.LF - r.EF;
    let FF = null;
    if (!done) {
      FF = succ[id].length ? Infinity : anchorFinish - r.EF;
      for (const s of succ[id]) {
        const t = R[s.id];
        FF = Math.min(FF, s.type === 'SS' ? t.ES - s.lagWd - r.ES : t.ES - s.lagWd - r.EF);
      }
    }
    const span = r.EF - r.ES;
    results[id] = {
      ES: r.ES,
      EF: r.EF,
      LS: r.LS,
      LF: r.LF,
      TF,
      FF,
      isCritical: TF != null && TF <= 0,
      isNearCritical: TF != null && TF > 0 && TF <= nearCriticalWd,
      esDate: dateAt(calendar, projectStart, r.ES),
      efDate: finishDate(calendar, projectStart, r.EF, span),
      lsDate: dateAt(calendar, projectStart, r.LS),
      lfDate: finishDate(calendar, projectStart, r.LF, r.LF - r.LS),
      remainingWd: done ? 0 : r.rem,
      state: r.state,
    };
  }

  const post = runChecks(acts, { ...checks, cpm: results });
  warnings.push(...post.warnings);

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
