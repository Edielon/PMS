/* PMS — predecessor list editor: rows of (activity, FS/SS/FF/SF, lag in working days; negative = lead). */
import { Btn, IconBtn, Select, Input } from '../../components/ui';

export const LINK_TYPES = [
  { v: 'FS', l: 'Finish-to-start (FS)' },
  { v: 'SS', l: 'Start-to-start (SS)' },
  { v: 'FF', l: 'Finish-to-finish (FF)' },
  { v: 'SF', l: 'Start-to-finish (SF)' },
];

export function PredecessorEditor({ value, onChange, options, err }) {
  const rows = value || [];
  const set = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ink mb-1">Predecessors</legend>
      {rows.length === 0 && <p className="text-xs text-sub">No predecessors. This activity can start at the project start.</p>}
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto_6rem_auto] gap-2 items-end">
          <Select label={`Predecessor ${i + 1}`} value={r.activityId} onChange={(x) => set(i, { activityId: x })} options={options} placeholder="Select…" />
          <Select label="Link" value={r.type} onChange={(x) => set(i, { type: x })} options={LINK_TYPES} />
          <Input label="Lag (wd)" type="number" step={1} title="Working days. Use a negative number for a lead." value={r.lagWd} onChange={(x) => set(i, { lagWd: x === '' ? '' : Number(x) })} />
          <IconBtn icon="Trash2" label={`Remove predecessor ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))} />
        </div>
      ))}
      {err && <p className="text-xs text-red-700">{err}</p>}
      <Btn size="sm" icon="Plus" onClick={() => onChange([...rows, { activityId: '', type: 'FS', lagWd: 0 }])}>
        Add predecessor
      </Btn>
    </fieldset>
  );
}

/** Validation message for a predecessor list, or '' when valid. */
export function predecessorError(rows = [], selfId) {
  const seen = new Set();
  for (const [i, r] of rows.entries()) {
    if (!r.activityId) return `Predecessor ${i + 1}: select an activity or remove the row.`;
    if (r.activityId === selfId) return `Predecessor ${i + 1}: an activity cannot depend on itself. Choose another activity.`;
    if (seen.has(r.activityId)) return `Predecessor ${i + 1}: ${r.activityId} is listed twice. Remove one row.`;
    seen.add(r.activityId);
    if (!LINK_TYPES.some((t) => t.v === r.type)) return `Predecessor ${i + 1}: choose a link type (FS, SS, FF or SF).`;
    if (!Number.isInteger(Number(r.lagWd)) || r.lagWd === '')
      return `Predecessor ${i + 1}: enter the lag as a whole number of working days (negative for a lead, e.g. -2).`;
  }
  return '';
}
