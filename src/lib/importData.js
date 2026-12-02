/* PMS — read a data file made with Settings → Export data (JSON), so test projects can be passed
 * between browsers (for example, Karl prepares projects and Hanny imports them).
 * Everything is checked before anything is replaced; nothing here touches storage.
 */
import { seed } from './core.js';
import { migrateDB, projectCPM } from './cpm/migrate.js';

const LISTS = ['projects', 'activities', 'procurements', 'costs', 'delayCosts', 'risks', 'actions', 'documents', 'users', 'audit', 'evaluations', 'tests', 'customNotifs'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validIso = (s) => typeof s === 'string' && ISO.test(s) && !Number.isNaN(Date.parse(s));

/** Returns { ok, db, summary: { projects, activities }, errors } — errors say how to fix the file. */
export function parseImport(text) {
  let d;
  try {
    d = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: ['This is not a valid JSON file. Choose the file made with Settings → Export data (JSON).'] };
  }
  if (!d || typeof d !== 'object' || !Array.isArray(d.projects) || !Array.isArray(d.activities))
    return { ok: false, errors: ['This JSON file is not a PMS data export: it has no projects or activities. Choose the file made with Export data (JSON).'] };
  if (d.version !== 1 && d.version !== 2)
    return { ok: false, errors: [`This file is data version ${d.version}, which this version of PMS cannot read. Export it again from the same PMS version.`] };

  const errors = [];
  const fresh = seed();
  for (const k of LISTS) if (!Array.isArray(d[k])) d[k] = [];
  for (const k of ['settings', 'notifRead', 'reportApprovals']) if (!d[k] || typeof d[k] !== 'object') d[k] = fresh[k];
  d.session = { ...fresh.session, ...(d.session || {}) };

  const pids = new Set(d.projects.map((p) => p.id));
  for (const a of d.activities) if (!pids.has(a.pid)) errors.push(`Activity ${a.id} belongs to project ${a.pid}, which is not in the file.`);
  for (const p of d.projects) {
    if (p.start && !validIso(p.start)) errors.push(`Project ${p.id}: the start date "${p.start}" is not a valid date (YYYY-MM-DD).`);
    for (const h of (p.calendar && p.calendar.holidays) || [])
      if (!validIso(h)) errors.push(`Project ${p.id}: the holiday "${h}" is not a valid date (YYYY-MM-DD).`);
  }
  if (errors.length) return { ok: false, errors };

  let db;
  try {
    db = migrateDB(d).db;
  } catch (e) {
    return { ok: false, errors: [`The file could not be upgraded: ${e.message}`] };
  }
  for (const p of db.projects)
    try {
      projectCPM(db, p.id);
    } catch (e) {
      errors.push(`Project ${p.id}: the schedule could not be calculated (${e.message}).`);
    }
  if (errors.length) return { ok: false, errors };
  return { ok: true, db, summary: { projects: db.projects.length, activities: db.activities.length }, errors: [] };
}
