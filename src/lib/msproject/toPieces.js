/* PMS — step 2 of the template import: parsed MSPDI → library pieces in the fragnet format
 * (templates design §7.3, D1–D8, D11, D13). These are the mapping rules; they can be re-run
 * on stored files (reReadTemplates) when they change. Nothing is dropped silently: every
 * skipped or approximated item is an issue { severity, code, task, message }.
 */
import { makeCalendar, indexOf } from '../cpm/calendar.js';
import { durationToWd, lagToWd, isElapsedFormat, isPercentFormat } from './units.js';

export const TEMPLATE_CATEGORY = 'MS Project templates';
export const LOOSE_KEY = '__loose__';
const CONSTRAINT = { 1: 'ALAP', 2: 'MSO', 3: 'MFO', 4: 'SNET', 5: 'SNLT', 6: 'FNET', 7: 'FNLT' };
const TEXT1_ID = '188743731';

export const slug = (s, n = 20) =>
  String(s || '')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase()
    .slice(0, n)
    .replace(/-+$/, '') || 'PIECE';
const baseName = (f) => String(f || 'template').replace(/\.[^.]+$/, '');

/** The template's calendar as a PMS calendar (JS weekdays 0 = Sunday), plus whether it differs from Mon–Sat. */
function templateCalendar(parsed) {
  const cals = parsed.calendars || [];
  const c = cals.find((x) => x.uid === parsed.project.calendarUID) || cals.find((x) => x.isBase) || cals[0];
  if (!c || !c.weekDays.some((w) => w.dayType >= 1)) return { cal: makeCalendar({}), differs: false, name: null };
  const workDays = c.weekDays.filter((w) => w.dayType >= 1 && w.working).map((w) => w.dayType - 1);
  const holidays = [];
  for (const x of c.exceptions)
    if (x.working === false && x.from) {
      const end = x.to || x.from;
      for (let d = new Date(x.from + 'T00:00:00Z'), n = 0; d.toISOString().slice(0, 10) <= end && n < 366; d.setUTCDate(d.getUTCDate() + 1), n++)
        holidays.push(d.toISOString().slice(0, 10));
    }
  const differs = workDays.join() !== '1,2,3,4,5,6';
  return { cal: makeCalendar({ workDays: workDays.length ? workDays : [1, 2, 3, 4, 5, 6], holidays }), differs, name: c.name };
}

export function toPieces(parsed, { fileName = 'template.xml' } = {}) {
  const issues = [];
  const warn = (code, task, message) => issues.push({ severity: 'warning', code, task: task || null, message });
  const P = parsed.project || {};
  const mpd = P.minutesPerDay > 0 ? P.minutesPerDay : 480;
  const title = P.title || baseName(fileName);

  if (P.scheduleFromStart === false)
    warn('schedule-from-finish', null, 'The template is scheduled from its finish date. PMS schedules forward from the project start; links and durations are kept.');
  const { cal, differs, name: calName } = templateCalendar(parsed);
  if (differs || mpd !== 480)
    warn(
      'calendar',
      null,
      `The template calendar${calName ? ` "${calName}"` : ''} is not Mon–Sat, 8 hours a day. It is not applied: generated projects use their own PMS calendar. Durations were converted at ${mpd / 60} hours per working day.`,
    );

  // Outline: parents from the outline levels (file order), skipping the project summary (level 0).
  const all = (parsed.tasks || []).filter((t) => t.outlineLevel > 0 && !t.isNull);
  const byUid = new Map(all.map((t) => [t.uid, t]));
  const parent = new Map();
  const stack = [];
  for (const t of all) {
    stack.length = t.outlineLevel - 1;
    parent.set(t.uid, stack[t.outlineLevel - 2] ?? null);
    stack[t.outlineLevel - 1] = t.uid;
  }
  const ancestors = (uid) => {
    const out = [];
    for (let p = parent.get(uid); p != null; p = parent.get(p)) out.unshift(p);
    return out;
  };
  const skipped = new Set();
  for (const t of all)
    if (t.active === false || ancestors(t.uid).some((a) => byUid.get(a).active === false)) {
      skipped.add(t.uid);
      if (t.active === false) warn('inactive', t.name, `"${t.name}" is inactive in MS Project and was not imported.`);
    }
  const tasks = all.filter((t) => !skipped.has(t.uid));
  const leaves = tasks.filter((t) => !t.summary);
  const isLeaf = new Set(leaves.map((t) => t.uid));

  // Pieces: one per top-level summary task (D1); top-level tasks without a summary share one piece.
  const pieces = [];
  const pieceOf = new Map();
  const used = new Set();
  const newPiece = (key, name) => {
    let id = `MSP-${slug(key === LOOSE_KEY ? title : name)}`;
    for (let n = 2; used.has(id); n++) id = `MSP-${slug(key === LOOSE_KEY ? title : name, 17)}-${n}`;
    used.add(id);
    const p = {
      id,
      name,
      category: TEMPLATE_CATEGORY,
      repeatPer: 'level or area',
      levelChain: null,
      sampleQuantities: {},
      notes: '',
      activities: [],
      source: { kind: 'msproject', file: fileName, pieceKey: key },
    };
    pieces.push(p);
    return p;
  };
  const tops = new Map();
  let loose = null;
  for (const t of leaves) {
    const anc = ancestors(t.uid);
    let piece;
    if (anc.length) {
      const top = anc[0];
      if (!tops.has(top)) tops.set(top, newPiece(byUid.get(top).name, byUid.get(top).name));
      piece = tops.get(top);
    } else {
      if (!loose) {
        loose = newPiece(LOOSE_KEY, `${title} (tasks without a summary)`);
        warn('loose-tasks', null, `Some tasks are not under a summary task. They were put in one piece, "${loose.name}". Indent them under a summary in MS Project to make separate pieces.`);
      }
      piece = loose;
    }
    pieceOf.set(t.uid, piece);
  }
  const code = (uid) => `T${uid}`;

  // Raw links between tasks (summaries included), converted to working days.
  const raw = [];
  for (const t of tasks)
    for (const l of t.links) {
      const pred = byUid.get(l.predUid);
      if (l.crossProject) {
        warn('cross-project', t.name, `"${t.name}" links to a task in another project (${l.crossProjectName || 'external'}). That link was skipped.`);
        continue;
      }
      if (!l.type) {
        warn('unknown-link', t.name, `"${t.name}" has a link of unknown type ${l.typeCode}. That link was skipped; re-save the template from MS Project.`);
        continue;
      }
      if (!pred || skipped.has(pred.uid)) {
        warn('missing-link', t.name, `"${t.name}" links to a task that is missing or inactive (UID ${l.predUid}). That link was skipped.`);
        continue;
      }
      if (isElapsedFormat(l.lagFormat) || isPercentFormat(l.lagFormat))
        warn(
          'lag-format',
          t.name,
          `The lag on "${pred.name}" → "${t.name}" may be meant as ${isPercentFormat(l.lagFormat) ? 'a percentage' : 'elapsed time'} (format ${l.lagFormat}). It was treated as working time; check the lag.`,
        );
      const lag = lagToWd(l.lagTenths, mpd);
      if (lag.rounded)
        warn('rounded-lag', t.name, `The lag on "${pred.name}" → "${t.name}" (${+lag.raw.toFixed(2)} working days) was rounded to ${lag.wd}.`);
      raw.push({ from: pred.uid, to: t.uid, type: l.type, lagWd: lag.wd });
    }

  // Summary links (expanded): into a summary = its start activities; out of it = its end activities.
  const leavesUnder = (uid) => leaves.filter((x) => ancestors(x.uid).includes(uid)).map((x) => x.uid);
  const ends = (uid, startSide) => {
    const set = new Set(leavesUnder(uid));
    const inner = raw.filter((r) => set.has(r.from) && set.has(r.to));
    return [...set].filter((u) => !inner.some((r) => (startSide ? r.to : r.from) === u));
  };
  const links = [];
  for (const r of raw) {
    const froms = isLeaf.has(r.from) ? [r.from] : ends(r.from, false);
    const tos = isLeaf.has(r.to) ? [r.to] : ends(r.to, true);
    const sums = [r.from, r.to].filter((u) => !isLeaf.has(u)).map((u) => byUid.get(u).name);
    if (sums.length)
      warn(
        'summary-link',
        byUid.get(r.to).name,
        `A link to or from the summary task "${sums.join('", "')}" was attached to its ${isLeaf.has(r.from) ? 'first' : 'last'} activities. Link the activities directly in MS Project to be exact.`,
      );
    for (const f of froms) for (const t of tos) if (f !== t) links.push({ ...r, from: f, to: t });
  }

  // Activities.
  const fieldName = (id) => {
    const d = (parsed.customFields || []).find((c) => c.fieldId === id);
    return d && d.fieldName ? d.fieldName : id === TEXT1_ID ? 'Text1' : `Field ${id}`;
  };
  const progress = [];
  const actOf = new Map();
  for (const t of leaves) {
    const piece = pieceOf.get(t.uid);
    const elapsed = isElapsedFormat(t.durationFormat);
    let durationWd = 0;
    if (!t.milestone && t.durationMin != null && t.durationMin > 0) {
      const d = durationToWd(t.durationMin, mpd, elapsed);
      durationWd = d.wd;
      if (elapsed)
        warn('elapsed', t.name, `"${t.name}" has an elapsed duration (${+d.raw.toFixed(2)} calendar days). It was counted as ${d.wd} working days; PMS does not model 24/7 work.`);
      else if (d.rounded) warn('rounded-duration', t.name, `"${t.name}" (${+d.raw.toFixed(2)} working days) was rounded up to ${d.wd} working days.`);
    } else if (!t.milestone && t.durationMin == null) warn('no-duration', t.name, `"${t.name}" has no duration in the file. It was imported as a milestone (0 days); set the duration in the library.`);
    let constraint = null;
    const ct = CONSTRAINT[t.constraintType];
    if (ct === 'ALAP') {
      constraint = { type: 'ALAP', offsetWd: null };
      warn('alap', t.name, `"${t.name}" is "As late as possible". PMS does not apply this and schedules it as soon as possible.`);
    } else if (ct) {
      if (!t.constraintDate || !P.startDate)
        warn('constraint-date', t.name, `"${t.name}" has a constraint without a date. The constraint was skipped.`);
      else {
        let offsetWd = indexOf(cal, P.startDate, t.constraintDate);
        if (offsetWd < 0) {
          warn('constraint-date', t.name, `"${t.name}" has a constraint date before the template start. It was moved to the template start.`);
          offsetWd = 0;
        }
        constraint = { type: ct, offsetWd };
      }
    }
    if (t.percentComplete > 0 || t.actualStart || t.actualFinish) progress.push(t.name);
    if (t.manual) warn('manual', t.name, `"${t.name}" is a manually scheduled task. PMS schedules it automatically from its links.`);
    const customFields = {};
    for (const [id, v] of Object.entries(t.ext || {})) {
      const k = fieldName(id);
      customFields[k] = /^Number/.test(k) && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v;
    }
    const group = ancestors(t.uid)
      .slice(1)
      .map((u) => byUid.get(u).name)
      .join(' / ');
    const a = {
      code: code(t.uid),
      name: t.name,
      mode: 'fixed',
      durationWd,
      basis: `MS Project task ${t.id ?? t.uid}${t.wbs ? `, WBS ${t.wbs}` : ''}`,
      group,
      predecessors: [],
      constraint,
      customFields,
      manual: !!t.manual,
    };
    piece.activities.push(a);
    actOf.set(t.uid, a);
  }
  if (progress.length)
    warn('progress', null, `Templates should not carry progress. Percent complete and actual dates were ignored on: ${progress.join(', ')}.`);

  // Links inside a piece become predecessors; links between pieces become suggested cross-links (D13).
  const crossLinks = [];
  for (const l of links) {
    const pf = pieceOf.get(l.from);
    const pt = pieceOf.get(l.to);
    if (pf === pt) {
      const a = actOf.get(l.to);
      if (a.predecessors.some((p) => p.activity === code(l.from))) {
        warn('duplicate-link', a.name, `"${a.name}" is linked to "${byUid.get(l.from).name}" more than once. Only the first link was kept.`);
        continue;
      }
      a.predecessors.push({ activity: code(l.from), type: l.type, lagWd: l.lagWd });
    } else {
      const from = `${pf.id}:${code(l.from)}`;
      const to = `${pt.id}:${code(l.to)}`;
      if (!crossLinks.some((c) => c.from === from && c.to === to))
        crossLinks.push({ from, to, type: l.type, lagWd: l.lagWd, scope: 'same level', source: 'msproject', file: fileName, note: `${byUid.get(l.from).name} → ${byUid.get(l.to).name}` });
    }
  }
  return { pieces, crossLinks, issues };
}
