/* PMS — turn a fragnet generation into a new draft project (design D17). Mutates db. */
import { generate } from './generator.js';
import { validateSelection } from './regenerate.js';
import { syncPlannedDates } from '../cpm/sync.js';
import { projectCPM } from '../cpm/migrate.js';
import { makeCalendar, dateAt } from '../cpm/calendar.js';

const nextProjectId = (projects) => {
  const n = projects.map((p) => Number(String(p.id).replace(/\D/g, '')) || 0).reduce((m, x) => Math.max(m, x), 0) + 1;
  return `P-${String(n).padStart(3, '0')}`;
};

export function createGeneratedProject(db, { library, info, levels, selection, crossLinkOff = [], by, rd }) {
  const errors = validateSelection({ levels, selection });
  if (!info.name || !String(info.name).trim()) errors.unshift('Enter a project name.');
  if (!info.start) errors.unshift('Enter a project start date.');
  if (!selection.length) errors.push('Pick at least one fragnet.');
  if (errors.length) return { ok: false, errors };

  const g = generate({ library, levels, selection, crossLinkOff });
  const pid = nextProjectId(db.projects);
  const groups = [...new Set(g.activities.map((a) => a.wbsGroup))];
  db.projects.push({
    id: pid,
    name: info.name.trim(),
    code: info.code || `GEN-${pid}`,
    client: 'Generated schedule (test)',
    contractor: '',
    pm: by,
    pe: by,
    type: 'Generated from fragnets',
    location: '',
    contract: 0,
    budget: 0,
    start: info.start,
    finish: info.start,
    phase: 'Planning',
    status: 'Active',
    currency: 'PHP',
    desc: `Draft schedule generated from fragnet library ${library.current}. Rates: ${g.report.draft ? 'draft, not yet reviewed' : 'reviewed'}.`,
    team: [],
    demo: false,
    ack: true,
    baseline: null,
    generated: true,
    calendar: { workDays: info.workDays || [1, 2, 3, 4, 5, 6], holidays: info.holidays || [] },
    nearCriticalThresholdWd: 5,
    largeLagWd: 10,
    targetFinish: null,
    levels: [...levels],
    generationInstances: g.instances,
    crossLinkOff: [...crossLinkOff],
    libraryVersion: library.current,
    generationReport: g.report,
  });
  const cal = makeCalendar({ workDays: info.workDays || [1, 2, 3, 4, 5, 6], holidays: info.holidays || [] });
  g.activities.forEach(({ constraintOffset, ...a }) => {
    // D11: template constraint dates were stored as working-day offsets; date them from this project's start.
    if (constraintOffset)
      a.constraint = { type: constraintOffset.type, date: constraintOffset.type === 'ALAP' ? null : dateAt(cal, info.start, constraintOffset.offsetWd) };
    const gi = groups.indexOf(a.wbsGroup) + 1;
    db.activities.push({
      ...a,
      pid,
      wbs: `${gi}.${g.activities.filter((x) => x.wbsGroup === a.wbsGroup).indexOf(a) + 1}`,
      parent: a.wbsGroup,
      desc: a.basis ? `Fixed duration basis: ${a.basis}` : a.quantity != null ? `${a.quantity} ${a.unit} at ${a.rateUsed} ${a.unit}/crew-day × ${a.crewsUsed} crew(s).` : '',
      assignee: by,
      ps: info.start,
      pf: info.start,
      as: '',
      af: '',
      actual: 0,
      pred: (a.predecessors[0] || {}).activityId || '',
      dep: (a.predecessors[0] || {}).type || 'FS',
      ms: a.durationWd === 0,
      reason: '',
      ca: '',
      by,
      at: rd,
      percentComplete: 0,
      actualStart: null,
      actualFinish: null,
    });
  });
  syncPlannedDates(db, pid);
  const plan = projectCPM(db, pid);
  const p = db.projects.find((x) => x.id === pid);
  if (plan.ok) p.finish = plan.finishDate;
  return { ok: true, pid, report: g.report, plan };
}
