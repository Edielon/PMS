/* PMS — working-day calendar.
 *
 * CONVENTION (main brief §3.3): all CPM math uses an integer working-day index.
 * Index 0 is the first working day on or after the project start. An activity
 * with ES = 0 and duration 3 occupies working days 1–3 (indexes 0, 1, 2) and
 * has EF = 3. So the start date of an activity is dateAt(ES) and its finish
 * date is dateAt(EF - 1); a 0-day milestone sits at dateAt(ES).
 *
 * Dates are ISO 'YYYY-MM-DD' strings handled in UTC so local time zones never
 * shift a day. Weekdays use getUTCDay() numbers (0 = Sunday … 6 = Saturday).
 */

const DAY = 86400000;
const toMs = (iso) => {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(Date.parse(iso)))
    throw new Error(`Invalid date "${iso}". Dates must use the format YYYY-MM-DD.`);
  return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
};
const toIso = (ms) => new Date(ms).toISOString().slice(0, 10);

export function makeCalendar({ workDays = [1, 2, 3, 4, 5, 6], holidays = [] } = {}) {
  return {
    workDays: [...workDays].sort(),
    holidays: [...holidays].sort(),
    _work: new Set(workDays),
    _hol: new Set(holidays),
    _cache: new Map(),
  };
}

export function isWorkDay(cal, iso) {
  return cal._work.has(new Date(toMs(iso)).getUTCDay()) && !cal._hol.has(iso);
}

export function nextWorkDay(cal, iso) {
  if (!cal._work.size) throw new Error('Calendar has no working weekdays.');
  let ms = toMs(iso);
  while (!isWorkDay(cal, toIso(ms))) ms += DAY;
  return toIso(ms);
}

function series(cal, startIso, upTo) {
  const key = nextWorkDay(cal, startIso);
  let s = cal._cache.get(key);
  if (!s) {
    s = { dates: [key], index: new Map([[key, 0]]) };
    cal._cache.set(key, s);
  }
  while (s.dates.length <= upTo) {
    let ms = toMs(s.dates[s.dates.length - 1]) + DAY;
    while (!isWorkDay(cal, toIso(ms))) ms += DAY;
    const iso = toIso(ms);
    s.index.set(iso, s.dates.length);
    s.dates.push(iso);
  }
  return s;
}

/** Date of working-day index idx (idx may be negative: counts back from the start). */
export function dateAt(cal, startIso, idx) {
  if (idx >= 0) return series(cal, startIso, idx).dates[idx];
  let ms = toMs(nextWorkDay(cal, startIso));
  for (let n = 0; n > idx; ) {
    ms -= DAY;
    if (isWorkDay(cal, toIso(ms))) n--;
  }
  return toIso(ms);
}

/** Working-day index of a date (a non-working date snaps forward to the next working day). */
export function indexOf(cal, startIso, iso) {
  const start = nextWorkDay(cal, startIso);
  const d = nextWorkDay(cal, iso);
  if (d < start) return -countWorkDays(cal, d, toIso(toMs(start) - DAY));
  const s = series(cal, start, 0);
  while (!s.index.has(d)) series(cal, start, s.dates.length);
  return s.index.get(d);
}

export const startDate = (cal, startIso, ES) => dateAt(cal, startIso, ES);

export function finishDate(cal, startIso, EF, dur) {
  return dur > 0 ? dateAt(cal, startIso, EF - 1) : dateAt(cal, startIso, EF);
}

/** Number of working days from fromIso to toIso, both inclusive (0 if toIso < fromIso). */
export function countWorkDays(cal, fromIso, toIsoDate) {
  let n = 0;
  for (let ms = toMs(fromIso), end = toMs(toIsoDate); ms <= end; ms += DAY) if (isWorkDay(cal, toIso(ms))) n++;
  return n;
}
