/* PMS — Critical Path Method engine (main brief §3; MS Project templates design §7.4).
 *
 * CONVENTION: integer working-day index, day 0 = project start (see calendar.js).
 * ES/EF are the start/end of the index: ES = 0 and duration 3 means EF = 3, and
 * the activity occupies working days 1–3. Dates are produced only at the end.
 *
 * Links (lag L may be negative = lead). Forward candidate ES(j):
 *   FS EF(i)+L · SS ES(i)+L · FF EF(i)+L−dur(j) · SF ES(i)+L−dur(j)
 * Backward candidate LF(i):
 *   FS LS(j)−L · SS LS(j)−L+dur(i) · FF LF(j)−L · SF LF(j)−L+dur(i)
 * Every LF is also capped at the anchor finish, so an activity whose successors are
 * all start-based can never finish after the project.
 *
 * Constraints (activity.constraint = { type, date }; d = day index of the date):
 *   SNET ES≥d · FNET ES≥d+1−dur · SNLT LF≤d+dur · FNLT LF≤d+1 · MSO both · MFO both.
 *   ALAP is reported, not applied. Start constraints stop once an activity has started;
 *   finish constraints apply until it finishes (design D15).
 *
 * Pure function: no React, no storage.
 */
import { topoSort, successorsOf } from './network.js';
import { dateAt, finishDate, indexOf } from './calendar.js';
import { runChecks } from './checks.js';

export const CONSTRAINT_TYPES = {
  SNET: 'Start no earlier than',
  FNET: 'Finish no earlier than',
  SNLT: 'Start no later than',
  FNLT: 'Finish no later than',
  MSO: 'Must start on',
  MFO: 'Must finish on',
  ALAP: 'As late as possible (not applied)',
};

/** The activity's constraint; the older startNoEarlierThan field counts as SNET. */
export const constraintOf = (a) => a.constraint || (a.startNoEarlierThan ? { type: 'SNET', date: a.startNoEarlierThan } : null);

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
  const C = {}; // id -> { type, d } for applied constraints

  // Forward pass. Completed activities keep their actual dates. In-progress activities
  // keep their actual start; their remaining work starts at the data date or later
  // (retained logic: unfinished predecessors still hold it back). Not-started work
  // cannot start before the data date.
  for (const id of order) {
    const a = byId[id];
    const dur = a.durationWd;
    const started = !!(dataDate && a.actualStart);
    const done = started && !!a.actualFinish;
    // FF/SF candidates use the remaining duration of a started activity (design D15).
    const rem = started && !done ? Math.ceil(dur * (1 - (a.percentComplete || 0) / 100)) : dur;
    const c = constraintOf(a);
    if (c && c.type !== 'ALAP') C[id] = { type: c.type, d: Math.max(0, idx(c.date)), date: c.date };
    const k = C[id];
    let logic = 0;
    if (k && !started && (k.type === 'SNET' || k.type === 'MSO')) logic = Math.max(logic, k.d);
    if (k && !done && (k.type === 'FNET' || k.type === 'MFO')) logic = Math.max(logic, k.d + 1 - rem);
    let fsDriven = false;
    for (const p of a.predecessors || []) {
      const q = R[p.activityId];
      if (!q) continue;
      const lag = p.lagWd || 0;
      const cand =
        p.type === 'SS' ? q.ES + lag : p.type === 'FF' ? q.EF + lag - rem : p.type === 'SF' ? q.ES + lag - rem : q.EF + lag;
      const finishType = p.type !== 'SS' && p.type !== 'SF';
      if (cand > logic || (cand === logic && finishType)) fsDriven = finishType && cand > 0;
      logic = Math.max(logic, cand);
    }
    if (done) {
      const ES = idx(a.actualStart);
      R[id] = { ES, EF: Math.max(ES, idx(a.actualFinish) + 1), dur, state: 'done' };
    } else if (started) {
      const remStart = Math.max(dd, logic);
      R[id] = { ES: idx(a.actualStart), EF: remStart + rem, dur, rem, state: 'active' };
    } else {
      const ES = Math.max(logic, dd);
      R[id] = { ES, EF: ES + dur, dur, rem: dur, state: 'todo', fsDriven: fsDriven && ES === logic };
    }
  }
  const finish = order.reduce((m, id) => Math.max(m, R[id].EF), 0);
  const anchor = targetFinish ? 'target' : 'computed';
  const anchorFinish = targetFinish ? idx(targetFinish) + 1 : finish;

  // Backward pass. Every LF is capped at the anchor finish. Started activities ignore
  // start-based successor links (SS, SF): their start has already happened. A finished
  // successor no longer constrains (out-of-sequence progress).
  for (const id of [...order].reverse()) {
    const r = R[id];
    let LF = anchorFinish;
    const k = C[id];
    if (k && r.state === 'todo' && (k.type === 'SNLT' || k.type === 'MSO')) LF = Math.min(LF, k.d + r.dur);
    if (k && r.state !== 'done' && (k.type === 'FNLT' || k.type === 'MFO')) LF = Math.min(LF, k.d + 1);
    for (const s of succ[id]) {
      const t = R[s.id];
      const lag = s.lagWd;
      if (s.type === 'SS') {
        if (r.state === 'todo') LF = Math.min(LF, t.LS - lag + r.dur);
      } else if (s.type === 'SF') {
        if (r.state === 'todo' && t.state !== 'done') LF = Math.min(LF, t.LF - lag + r.dur);
      } else if (s.type === 'FF') {
        if (t.state !== 'done') LF = Math.min(LF, t.LF - lag);
      } else if (t.state !== 'done') LF = Math.min(LF, t.LS - lag);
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
  // FF = the smallest slack over each successor link's own rule.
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
        const slack = s.type === 'SS' ? t.ES - r.ES : s.type === 'FF' ? t.EF - r.EF : s.type === 'SF' ? t.EF - r.ES : t.ES - r.EF;
        FF = Math.min(FF, slack - s.lagWd);
      }
    }
    const span = r.EF - r.ES;
    // Finish milestone (0 days, driven by a finish link): dated on its predecessor's finish day, as MS Project does.
    const ms = r.dur === 0 && r.fsDriven;
    const at = (i) => dateAt(calendar, projectStart, ms ? Math.max(0, i - 1) : i);
    results[id] = {
      ES: r.ES,
      EF: r.EF,
      LS: r.LS,
      LF: r.LF,
      TF,
      FF,
      isCritical: TF != null && TF <= 0,
      isNearCritical: TF != null && TF > 0 && TF <= nearCriticalWd,
      esDate: ms ? at(r.ES) : dateAt(calendar, projectStart, r.ES),
      efDate: ms ? at(r.EF) : finishDate(calendar, projectStart, r.EF, span),
      lsDate: ms ? at(r.LS) : dateAt(calendar, projectStart, r.LS),
      lfDate: ms ? at(r.LF) : finishDate(calendar, projectStart, r.LF, r.LF - r.LS),
      remainingWd: done ? 0 : r.rem,
      state: r.state,
    };
  }

  const post = runChecks(acts, { ...checks, cpm: results });
  warnings.push(...post.warnings);
  // Constraints the logic cannot meet (MS Project reports these as conflicts too).
  for (const id of order) {
    const k = C[id];
    const r = R[id];
    if (!k || r.state === 'done') continue;
    const late =
      (r.state === 'todo' && (k.type === 'SNLT' || k.type === 'MSO') && r.ES > k.d) ||
      ((k.type === 'FNLT' || k.type === 'MFO') && r.EF > k.d + 1);
    if (late)
      warnings.push({
        code: 'constraint-conflict',
        severity: 'warning',
        ids: [id],
        message: `${byId[id].name || id}: the links push it past its "${CONSTRAINT_TYPES[k.type]}" date (${k.date}). Check the links or the date.`,
      });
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
