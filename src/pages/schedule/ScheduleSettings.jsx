/* PMS — per-project CPM settings (main brief §3.1): calendar, holidays, thresholds, target finish. */
import { FormModal } from '../../components/ui';
import { validDate } from '../../lib/core';
import { syncPlannedDates } from '../../lib/cpm/sync';

const DAYS = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [0, 'Sun'],
];

export function ScheduleSettings({ open, onClose, P, update, log, toast, guard }) {
  if (!open) return null;
  const cal = P.calendar || { workDays: [1, 2, 3, 4, 5, 6], holidays: [] };
  const fields = [
    {
      k: 'workDays',
      label: 'Working days',
      type: 'custom',
      full: true,
      render: (val, set, err) => (
        <fieldset>
          <legend className="text-sm font-medium text-ink mb-1">Working days</legend>
          <div className="flex flex-wrap gap-3">
            {DAYS.map(([n, l]) => (
              <label key={n} className="flex items-center gap-1 text-sm">
                <input
                  type="checkbox"
                  className="accent-[#1769AA]"
                  checked={val.includes(n)}
                  onChange={() => set(val.includes(n) ? val.filter((x) => x !== n) : [...val, n])}
                />
                {l}
              </label>
            ))}
          </div>
          {err && <p className="text-xs text-red-700 mt-1">{err}</p>}
        </fieldset>
      ),
    },
    {
      k: 'holidays',
      label: 'Holidays (one date per line, YYYY-MM-DD)',
      type: 'textarea',
      rows: 4,
      hint: 'Non-working dates on the project calendar. Leave empty if none.',
    },
    { k: 'nearCriticalThresholdWd', label: 'Near-critical threshold (working days)', type: 'number', min: 0, step: 1, req: true },
    { k: 'largeLagWd', label: 'Long-lag warning above (working days)', type: 'number', min: 0, step: 1, req: true },
    {
      k: 'targetFinish',
      label: 'Target finish date',
      type: 'date',
      hint: 'Optional. When set, float is measured against this date, so a late forecast shows negative float.',
    },
  ];
  const validate = (v) => {
    const e = {};
    if (!v.workDays.length) e.workDays = 'Tick at least one working day.';
    const bad = String(v.holidays || '')
      .split(/\s+/)
      .filter(Boolean)
      .filter((d) => !validDate(d) || !/^\d{4}-\d{2}-\d{2}$/.test(d));
    if (bad.length) e.holidays = `These are not valid dates: ${bad.join(', ')}. Use the format YYYY-MM-DD.`;
    for (const k of ['nearCriticalThresholdWd', 'largeLagWd'])
      if (!Number.isInteger(Number(v[k]))) e[k] = 'Enter a whole number of working days.';
    return e;
  };
  const submit = (v) => {
    if (!guard('Schedule', 'e')) return;
    const next = {
      calendar: {
        workDays: [...v.workDays].sort(),
        holidays: [...new Set(String(v.holidays || '').split(/\s+/).filter(Boolean))].sort(),
      },
      nearCriticalThresholdWd: Number(v.nearCriticalThresholdWd),
      largeLagWd: Number(v.largeLagWd),
      targetFinish: v.targetFinish || null,
    };
    update((d) => {
      Object.assign(
        d.projects.find((x) => x.id === P.id),
        next,
      );
      syncPlannedDates(d, P.id);
    });
    log('Schedule settings changed', 'Schedule', P.id, '—', `${next.calendar.workDays.length}-day week; ${next.calendar.holidays.length} holidays`);
    toast('success', 'Schedule settings saved. The schedule was recalculated.');
    onClose();
  };
  return (
    <FormModal
      open
      onClose={onClose}
      title="Schedule settings"
      icon="Settings2"
      fields={fields}
      initial={{
        workDays: cal.workDays,
        holidays: (cal.holidays || []).join('\n'),
        nearCriticalThresholdWd: P.nearCriticalThresholdWd ?? 5,
        largeLagWd: P.largeLagWd ?? 10,
        targetFinish: P.targetFinish || '',
      }}
      validate={validate}
      onSubmit={submit}
      submitLabel="Save and recalculate"
    />
  );
}
