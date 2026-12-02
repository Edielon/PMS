/* PMS — CPM columns for the activity table (main brief §6.1), a column picker and the check badge (§5). */
import { useState } from 'react';
import { fmtD } from '../../lib/core';
import { Btn, Chip, Icon, Modal } from '../../components/ui';

const KEY = 'pms-cpm-columns';
export const CPM_COLS = [
  { k: 'cES', label: 'ES' },
  { k: 'cEF', label: 'EF' },
  { k: 'cLS', label: 'LS' },
  { k: 'cLF', label: 'LF' },
  { k: 'cTF', label: 'Total float' },
  { k: 'cFF', label: 'Free float' },
  { k: 'cBTF', label: 'Baseline TF' },
  { k: 'cER', label: 'Float erosion' },
  { k: 'cTag', label: 'Critical' },
];

export function useCpmColumns() {
  const [shown, setShown] = useState(() => {
    try {
      const v = JSON.parse(window.localStorage.getItem(KEY));
      if (Array.isArray(v)) return v;
    } catch (e) {
      /* storage unavailable: use defaults */
    }
    return CPM_COLS.map((c) => c.k);
  });
  const toggle = (k) => {
    const next = shown.includes(k) ? shown.filter((x) => x !== k) : [...shown, k];
    setShown(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch (e) {
      /* ignore */
    }
  };
  return [shown, toggle];
}

export function FloatValue({ v }) {
  if (v == null) return <span className="text-sub" title="Completed: float does not apply">n/a</span>;
  return <span className={v < 0 ? 'text-red-700 font-semibold' : v === 0 ? 'text-red-700' : ''}>{v < 0 ? `−${-v}` : v}</span>;
}

export function CritTag({ a }) {
  if (a.isCritical)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700" title="Total float is 0 or less">
        <Icon n="Flame" s={14} /> Critical
      </span>
    );
  if (a.isNearCritical)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700" title="Total float within the near-critical threshold">
        <Icon n="TriangleAlert" s={14} /> Near-critical
      </span>
    );
  return <span className="text-xs text-sub">{a.cpm ? 'No' : '—'}</span>;
}

/** Table column definitions for the CPM values, filtered to the visible ones. */
export function cpmCols(C, shown) {
  const base = (C.cpmBaseline && C.cpmBaseline.acts) || {};
  const r = (a) => a.cpm || {};
  const all = {
    cES: { render: (a) => fmtD(r(a).esDate), sort: (a) => r(a).ES },
    cEF: { render: (a) => fmtD(r(a).efDate), sort: (a) => r(a).EF },
    cLS: { render: (a) => (r(a).TF == null ? '—' : fmtD(r(a).lsDate)), sort: (a) => r(a).LS },
    cLF: { render: (a) => (r(a).TF == null ? '—' : fmtD(r(a).lfDate)), sort: (a) => r(a).LF },
    cTF: { render: (a) => (a.cpm ? <FloatValue v={a.cpm.TF} /> : '—'), sort: (a) => r(a).TF ?? 1e9 },
    cFF: { render: (a) => (a.cpm ? <FloatValue v={a.cpm.FF} /> : '—'), sort: (a) => r(a).FF ?? 1e9 },
    cBTF: { render: (a) => (base[a.id] ? <FloatValue v={base[a.id].TF} /> : '—'), sort: (a) => (base[a.id] ? base[a.id].TF : 1e9) },
    cER: {
      render: (a) => {
        const e = C.erosion[a.id];
        return e == null ? '—' : <span className={e > 0 ? 'text-amber-700 font-semibold' : ''}>{e > 0 ? `+${e}` : e}</span>;
      },
      sort: (a) => C.erosion[a.id] ?? -1e9,
    },
    cTag: { render: (a) => <CritTag a={a} />, sort: (a) => (a.isCritical ? 0 : a.isNearCritical ? 1 : 2) },
  };
  return CPM_COLS.filter((c) => shown.includes(c.k)).map((c) => ({ k: c.k, label: c.label, cls: 'whitespace-nowrap', ...all[c.k] }));
}

export function ColumnPicker({ shown, toggle }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <Btn size="sm" icon="Columns3" onClick={() => setOpen(!open)} aria-expanded={open}>
        CPM columns
      </Btn>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-52 rounded-lg border border-line bg-white p-2 shadow-lg">
          {CPM_COLS.map((c) => (
            <label key={c.k} className="flex items-center gap-2 px-1 py-1 text-sm cursor-pointer">
              <input type="checkbox" checked={shown.includes(c.k)} onChange={() => toggle(c.k)} className="accent-[#1769AA]" />
              {c.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function CheckBadge({ C, onOpenAct }) {
  const [open, setOpen] = useState(false);
  const errors = C.cpmErrors || [];
  const warnings = (C.cpmStale ? [] : (C.cpm && C.cpm.warnings) || []);
  const text = errors.length
    ? `Schedule check: ${errors.length} error${errors.length > 1 ? 's' : ''}`
    : warnings.length
      ? `Schedule check: ${warnings.length} warning${warnings.length > 1 ? 's' : ''}`
      : 'Schedule check: clean';
  const tone = errors.length ? 'text-red-800 bg-red-50 border-red-200' : warnings.length ? 'text-amber-900 bg-amber-50 border-amber-200' : 'text-green-800 bg-green-50 border-green-200';
  const icon = errors.length ? 'OctagonX' : warnings.length ? 'TriangleAlert' : 'CircleCheck';
  const list = [...errors, ...warnings];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${tone}`}>
        <Icon n={icon} s={14} />
        {text}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Schedule check" icon="ListChecks" size="lg"
        subtitle="Automatic checks run before every CPM calculation. Errors stop the calculation; warnings don't.">
        {list.length === 0 ? (
          <p className="text-sm text-sub">No problems found.</p>
        ) : (
          <ul className="divide-y divide-line">
            {list.map((i, n) => (
              <li key={n} className="py-2 flex gap-2 text-sm">
                <Icon n={i.severity === 'error' ? 'OctagonX' : 'TriangleAlert'} s={16} className={i.severity === 'error' ? 'text-red-700 mt-0.5' : 'text-amber-700 mt-0.5'} />
                <div className="min-w-0">
                  <div>
                    <span className="font-semibold">{i.severity === 'error' ? 'Error' : 'Warning'}:</span> {i.message}
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {i.ids.map((id) => (
                      <button key={id} type="button" className="text-xs text-brand underline" onClick={() => { setOpen(false); onOpenAct(id); }}>
                        Open {id}
                      </button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}

export function FinishLine({ C }) {
  if (!C.forecastFinish) return null;
  const f = C.forecastFinish;
  const b = C.baselineFinish;
  let delta = null;
  if (b && C.cpmBaseline) delta = (C.cpm.finish ?? 0) - C.cpmBaseline.finish;
  return (
    <Chip tone={delta > 0 ? 'orange' : 'blue'}>
      <Icon n="Flag" s={14} />
      {`Forecast finish: ${fmtD(f)}`}
      {b ? ` (baseline ${fmtD(b)}, ${delta > 0 ? '+' : ''}${delta} working days)` : ' (no baseline)'}
    </Chip>
  );
}
