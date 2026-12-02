/* PMS — CPM validation view (main brief §11.3, design D13): ES/EF/LS/LF/TF/FF per activity with CSV export,
 * for comparison with hand computation and MS Project / ProjectLibre. */
import { useState } from 'react';
import { fmtD } from '../../lib/core';
import { Btn, Check, Notice, Table, useApp } from '../../components/ui';
import { toValidationCsv } from '../../lib/cpm/validationCsv';
import { predText } from '../../lib/cpm/sync';
import { FloatValue } from './CpmColumns';

const DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function Validation({ C }) {
  const { saveFile } = useApp();
  const [withProgress, setWithProgress] = useState(false);
  const cpm = withProgress ? C.cpm : C.cpmPlan;
  if (!cpm) return <Notice tone="yellow">This project has no CPM settings yet.</Notice>;
  if (!cpm.ok)
    return (
      <Notice tone="red" icon="OctagonX">
        The schedule has errors, so there are no results to validate. Open the schedule check to see what to fix.
      </Notice>
    );
  const acts = C.acts.filter((a) => cpm.results[a.id]);
  const cal = C.P.calendar || {};
  const exportCsv = () =>
    saveFile(`${C.P.code || C.P.id}-cpm-validation${withProgress ? '-' + C.rd : ''}.csv`, toValidationCsv(cpm, acts));
  return (
    <div className="space-y-3">
      <Notice tone="blue" icon="Calculator">
        {withProgress
          ? `Reporting-date run (data date ${fmtD(C.rd)}): uses actual dates and percent complete.`
          : 'Plan network with no progress: use this to compare with a hand calculation or a fresh MS Project file.'}{' '}
        Working days: {(cal.workDays || []).map((d) => DAYN[d]).join(', ') || 'none'}; holidays: {(cal.holidays || []).length}.
        Backward pass anchored to {cpm.anchor === 'target' ? `the target finish (${fmtD(C.P.targetFinish)})` : 'the calculated finish'}. Day 0 = first working
        day; an activity with ES 0 and duration 3 has EF 3.
      </Notice>
      <div className="flex flex-wrap items-center gap-4">
        <Check label="Show reporting-date run" checked={withProgress} onChange={setWithProgress} />
        <span className="text-sm text-sub">
          Finish: working day {cpm.finish} ({fmtD(cpm.finishDate)}); critical path: {cpm.criticalPath.join(' → ') || 'none'}
        </span>
        <Btn icon="Download" onClick={exportCsv} className="ml-auto">
          Export CSV
        </Btn>
      </div>
      <Table
        caption="CPM validation table"
        rows={acts}
        cols={[
          { k: 'id', label: 'ID' },
          { k: 'name', label: 'Activity' },
          { k: 'durationWd', label: 'Dur (wd)' },
          { k: 'preds', label: 'Predecessors', nosort: true, render: (a) => predText(a.predecessors) || '—' },
          ...['ES', 'EF', 'LS', 'LF'].map((k) => ({ k, label: k, render: (a) => cpm.results[a.id][k], sort: (a) => cpm.results[a.id][k] })),
          { k: 'TF', label: 'TF', render: (a) => <FloatValue v={cpm.results[a.id].TF} />, sort: (a) => cpm.results[a.id].TF ?? 1e9 },
          { k: 'FF', label: 'FF', render: (a) => <FloatValue v={cpm.results[a.id].FF} />, sort: (a) => cpm.results[a.id].FF ?? 1e9 },
          { k: 'crit', label: 'Critical', render: (a) => (cpm.results[a.id].isCritical ? 'Yes' : 'No') },
          { k: 'dates', label: 'ES / EF dates', nosort: true, render: (a) => `${fmtD(cpm.results[a.id].esDate)} – ${fmtD(cpm.results[a.id].efDate)}` },
        ]}
      />
    </div>
  );
}
