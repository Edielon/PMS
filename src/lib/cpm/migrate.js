/* PMS — upgrade saved data (version 1) to the CPM model (version 2), design D1/D11.
 *
 * Interim Norbert logic: durations come from the planned dates, each activity keeps
 * its existing single predecessor, and the lag is the working-day gap that
 * reproduces the planned start. An FS link that would need a negative lag (the
 * activity overlaps its predecessor) becomes SS + lag. Nothing is invented: the
 * result reproduces the planned dates exactly. Hanny's real logic replaces it.
 */
import { makeCalendar, indexOf, countWorkDays } from './calendar.js';
import { computeCPM } from './cpm.js';
import { snapshotBaseline } from './baseline.js';

const MON_FRI = [1, 2, 3, 4, 5];
const MON_SAT = [1, 2, 3, 4, 5, 6];
const dow = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay();

/** Run the CPM engine for one project of a version-2 db. */
export function projectCPM(db, pid, { dataDate = null } = {}) {
  const p = db.projects.find((x) => x.id === pid);
  const acts = db.activities.filter((a) => a.pid === pid);
  return computeCPM({
    activities: acts,
    calendar: makeCalendar(p.calendar || {}),
    projectStart: cpmStart(p, acts),
    dataDate,
    targetFinish: p.targetFinish || null,
    nearCriticalWd: p.nearCriticalThresholdWd ?? 5,
    checks: {
      largeLagWd: p.largeLagWd ?? 10,
      materials: (db.procurements || [])
        .filter((x) => x.pid === pid && x.act)
        .map((x) => ({ id: x.id, item: x.item, act: x.act, required: x.required })),
    },
  });
}

/** Project start for the working-day index (design D8): the project start, or the earliest planned start if earlier or unset. */
export function cpmStart(p, acts) {
  const starts = acts.map((a) => a.ps).filter(Boolean).sort();
  if (!p.start) return starts[0] || new Date().toISOString().slice(0, 10);
  return starts[0] && starts[0] < p.start ? starts[0] : p.start;
}

export function migrateDB(db) {
  const report = [];
  if (db.version >= 2) return { db, report };
  for (const p of db.projects) {
    const acts = db.activities.filter((a) => a.pid === p.id);
    const anySaturday = acts.some((a) => [a.ps, a.pf].some((d) => d && dow(d) === 6));
    p.calendar = p.calendar || { workDays: anySaturday ? MON_SAT : MON_FRI, holidays: [] };
    Object.assign(p, {
      nearCriticalThresholdWd: p.nearCriticalThresholdWd ?? 5,
      largeLagWd: p.largeLagWd ?? 10,
      targetFinish: p.targetFinish ?? p.finish ?? null,
      levels: p.levels || [],
      generationInstances: p.generationInstances || [],
      interimLogic: true,
    });
    const cal = makeCalendar(p.calendar);
    const start = cpmStart(p, acts);
    const idx = (iso) => indexOf(cal, start, iso);
    const byId = Object.fromEntries(acts.map((a) => [a.id, a]));
    for (const a of acts) {
      a.durationWd = a.ms ? 0 : Math.max(0, countWorkDays(cal, a.ps, a.pf));
      a.predecessors = String(a.pred || '')
        .split(/[,;\s]+/)
        .filter(Boolean)
        .map((pid) => {
          const q = byId[pid];
          if (!q) return { activityId: pid, type: a.dep === 'SS' ? 'SS' : 'FS', lagWd: 0 };
          const qEF = idx(q.ps) + (q.ms ? 0 : Math.max(0, countWorkDays(cal, q.ps, q.pf)));
          const fsLag = idx(a.ps) - qEF;
          const ssLag = idx(a.ps) - idx(q.ps);
          if (a.dep !== 'SS' && fsLag >= 0) return { activityId: pid, type: 'FS', lagWd: fsLag };
          if (ssLag >= 0) return { activityId: pid, type: 'SS', lagWd: ssLag };
          report.push({ pid: p.id, actId: a.id, note: `${a.id} starts before ${pid} starts; linked SS + 0, so its planned start is not reproduced.` });
          return { activityId: pid, type: 'SS', lagWd: 0 };
        });
      a.percentComplete = a.actual ?? 0;
      a.actualStart = a.as || null;
      a.actualFinish = a.af || null;
      delete a.crit;
    }
    if (p.baseline) {
      const plan = computeCPM({ activities: acts, calendar: cal, projectStart: start, targetFinish: null });
      if (plan.ok) p.baseline.cpm = snapshotBaseline(plan);
    }
  }
  db.version = 2;
  return { db, report };
}
