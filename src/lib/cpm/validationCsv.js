/* PMS — CSV export of CPM results for validation against hand calculation and MS Project (main brief §11.3). */
import { predText } from './sync.js';

export const VALIDATION_HEADER = 'ID,Name,Duration (wd),Predecessors,ES,EF,LS,LF,TF,FF,Critical,ES date,EF date,LS date,LF date';

const cell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toValidationCsv(cpm, activities) {
  const rows = [VALIDATION_HEADER];
  for (const a of activities) {
    const r = cpm.results[a.id];
    if (!r) continue;
    rows.push(
      [a.id, a.name, a.durationWd, predText(a.predecessors), r.ES, r.EF, r.LS, r.LF, r.TF, r.FF, r.isCritical ? 'Yes' : 'No', r.esDate, r.efDate, r.lsDate, r.lfDate]
        .map(cell)
        .join(','),
    );
  }
  return rows.join('\n') + '\n';
}
