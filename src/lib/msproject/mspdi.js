/* PMS — step 1 of the template import: MS Project XML (MSPDI) → plain data (templates design §7.2).
 * No PMS rules here: every field read is kept as it is in the file. Elements are matched by
 * local name, so files with or without the 2007 namespace both work. Never throws.
 */
import { parseDuration } from './units.js';

export const LINK_TYPE = { 0: 'FF', 1: 'FS', 2: 'SF', 3: 'SS' };

const kids = (el, name) => (el ? [...el.children].filter((c) => c.localName === name) : []);
const kid = (el, name) => kids(el, name)[0] || null;
const txt = (el, name) => {
  const c = kid(el, name);
  return c ? c.textContent.trim() : null;
};
const num = (el, name, dflt = null) => {
  const t = txt(el, name);
  return t === null || t === '' || Number.isNaN(Number(t)) ? dflt : Number(t);
};
const flag = (el, name) => {
  const t = txt(el, name);
  return t === null ? null : t === '1' || t.toLowerCase() === 'true';
};
const day = (t) => (t ? t.slice(0, 10) : null);
const fail = (message) => ({ ok: false, issues: [{ severity: 'error', code: 'unreadable', message }] });

export function parseMspdi(text) {
  if (typeof text !== 'string' || !text.trim()) return fail('The file is empty. Save the template in MS Project as "XML Format (*.xml)" and choose that file.');
  const Parser = globalThis.DOMParser;
  if (!Parser) return fail('This browser cannot read XML files.');
  const doc = new Parser().parseFromString(text.replace(/^﻿/, ''), 'application/xml');
  if (doc.getElementsByTagName('parsererror').length || !doc.documentElement)
    return fail('This file is not valid XML. In MS Project use File → Save As → "XML Format (*.xml)" and choose that file.');
  const root = doc.documentElement;
  if (root.localName !== 'Project')
    return fail(`This XML file is not an MS Project file (it starts with <${root.localName}>, not <Project>). Save the template from MS Project as XML.`);

  const project = {
    name: txt(root, 'Name'),
    title: txt(root, 'Title'),
    startDate: day(txt(root, 'StartDate')),
    minutesPerDay: num(root, 'MinutesPerDay', 480),
    minutesPerWeek: num(root, 'MinutesPerWeek', null),
    calendarUID: num(root, 'CalendarUID', null),
    scheduleFromStart: flag(root, 'ScheduleFromStart') !== false,
  };

  const customFields = kids(kid(root, 'ExtendedAttributes'), 'ExtendedAttribute').map((e) => ({
    fieldId: txt(e, 'FieldID'),
    fieldName: txt(e, 'FieldName'),
    alias: txt(e, 'Alias'),
  }));

  const calendars = kids(kid(root, 'Calendars'), 'Calendar').map((c) => ({
    uid: num(c, 'UID'),
    name: txt(c, 'Name'),
    isBase: flag(c, 'IsBaseCalendar'),
    baseUid: num(c, 'BaseCalendarUID'),
    weekDays: kids(kid(c, 'WeekDays'), 'WeekDay').map((w) => ({
      dayType: num(w, 'DayType'),
      working: flag(w, 'DayWorking'),
      from: day(txt(kid(w, 'TimePeriod'), 'FromDate')),
      to: day(txt(kid(w, 'TimePeriod'), 'ToDate')),
    })),
    exceptions: kids(kid(c, 'Exceptions'), 'Exception').map((x) => ({
      name: txt(x, 'Name'),
      from: day(txt(kid(x, 'TimePeriod'), 'FromDate')),
      to: day(txt(kid(x, 'TimePeriod'), 'ToDate')),
      working: flag(x, 'DayWorking'),
    })),
  }));

  const tasks = kids(kid(root, 'Tasks'), 'Task').map((t) => {
    const ext = {};
    for (const e of kids(t, 'ExtendedAttribute')) ext[txt(e, 'FieldID')] = txt(e, 'Value');
    return {
      uid: num(t, 'UID'),
      id: num(t, 'ID'),
      name: txt(t, 'Name') || '',
      wbs: txt(t, 'WBS'),
      outlineNumber: txt(t, 'OutlineNumber'),
      outlineLevel: num(t, 'OutlineLevel', 1),
      summary: flag(t, 'Summary') === true,
      milestone: flag(t, 'Milestone') === true,
      durationMin: parseDuration(txt(t, 'Duration')),
      durationFormat: num(t, 'DurationFormat', 7),
      constraintType: num(t, 'ConstraintType', 0),
      constraintDate: day(txt(t, 'ConstraintDate')),
      percentComplete: num(t, 'PercentComplete', 0),
      actualStart: day(txt(t, 'ActualStart')),
      actualFinish: day(txt(t, 'ActualFinish')),
      notes: txt(t, 'Notes'),
      manual: flag(t, 'Manual'),
      active: flag(t, 'Active'),
      calendarUID: num(t, 'CalendarUID'),
      isNull: flag(t, 'IsNull') === true,
      ext,
      links: kids(t, 'PredecessorLink').map((l) => {
        const typeCode = num(l, 'Type', 1);
        return {
          predUid: num(l, 'PredecessorUID'),
          type: LINK_TYPE[typeCode] || null,
          typeCode,
          lagTenths: num(l, 'LinkLag', 0),
          lagFormat: num(l, 'LagFormat', 7),
          crossProject: flag(l, 'CrossProject') === true,
          crossProjectName: txt(l, 'CrossProjectName'),
        };
      }),
    };
  });

  if (!tasks.some((t) => t.outlineLevel > 0 && !t.isNull))
    return fail('This MS Project file has no tasks. Add the template tasks in MS Project and save it as XML again.');
  return { ok: true, project, calendars, tasks, customFields, issues: [] };
}
