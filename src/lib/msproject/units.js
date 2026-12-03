/* PMS — MS Project (MSPDI) time units → whole working days (templates design D3–D5).
 * Durations are ISO time spans (PT16H0M0S); LinkLag is in tenths of a minute.
 * Format codes (DurationFormat, and LagFormat where it uses the same codes): 3 m, 4 em,
 * 5 h, 6 eh, 7 d, 8 ed, 9 w, 10 ew, 11 mo, 12 emo, 19 %, 20 e%; 35–53 are the
 * estimated ("?") forms, i.e. the same code + 32.
 */

const ELAPSED = new Set([4, 6, 8, 10, 12, 20]);
const PERCENT = new Set([19, 20]);
const base = (code) => {
  const n = Number(code);
  return n >= 35 && n <= 53 ? n - 32 : n;
};
export const isElapsedFormat = (code) => ELAPSED.has(base(code));
export const isPercentFormat = (code) => PERCENT.has(base(code));

/** 'PT16H30M0S' or 'P1DT2H' → minutes (a day in the ISO span = 24 h). Unknown text → null. */
export function parseDuration(iso) {
  if (typeof iso !== 'string') return null;
  const m = /^(-)?P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(iso.trim());
  if (!m) return null;
  const [, neg, d, h, mi, s] = m;
  const min = Number(d || 0) * 1440 + Number(h || 0) * 60 + Number(mi || 0) + Number(s || 0) / 60;
  return neg ? -min : min;
}

const perDay = (minutesPerDay, elapsed) => (elapsed ? 1440 : minutesPerDay > 0 ? minutesPerDay : 480);
const clean = (n) => (Object.is(n, -0) ? 0 : n);

/** Duration minutes → whole working days, rounded up. Elapsed time counts 24 h per day. */
export function durationToWd(minutes, minutesPerDay = 480, elapsed = false) {
  const raw = (minutes || 0) / perDay(minutesPerDay, elapsed);
  const wd = clean(Math.ceil(raw - 1e-9));
  return { wd, raw, rounded: Math.abs(wd - raw) > 1e-9 };
}

/** LinkLag (tenths of a minute) → whole working days, rounded to the nearest day. */
export function lagToWd(tenths, minutesPerDay = 480, elapsed = false) {
  const raw = (tenths || 0) / 10 / perDay(minutesPerDay, elapsed);
  const wd = clean(Math.sign(raw) * Math.round(Math.abs(raw)));
  return { wd, raw, rounded: Math.abs(wd - raw) > 1e-9 };
}
