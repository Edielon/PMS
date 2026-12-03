/* PMS — "Generate schedule" wizard (generator brief §G5.2–G5.4, design D17).
 * Steps: project & levels → fragnets → instances → quantities & crews → preview → generate.
 * Generating creates a new draft project; existing projects are never touched.
 */
import { useMemo, useState } from 'react';
import { fmtD } from '../../lib/core';
import { Btn, Check, Chip, Icon, Input, Modal, Notice, useApp } from '../../components/ui';
import { loadLibrary } from '../../lib/fragnets/library';
import { buildInstances, generateActivities, generate } from '../../lib/fragnets/generator';
import { crossLinkId } from '../../lib/fragnets/links';
import { validateSelection } from '../../lib/fragnets/regenerate';
import { createGeneratedProject } from '../../lib/fragnets/project';
import { computeCPM } from '../../lib/cpm/cpm';
import { makeCalendar } from '../../lib/cpm/calendar';
import { DraftBadge, DRAFT_TEXT } from './FragnetLibrary';
import { isTemplate } from '../../lib/fragnets/templates';
import { lagText } from '../../lib/cpm/sync';

const STEPS = ['Project and levels', 'Fragnets', 'Instances', 'Quantities and crews', 'Preview', 'Generate'];
const DAYS = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [0, 'Sun'],
];
const usesLevels = (f) => f.repeatPer.includes('level');
const usesLabels = (f) => f.repeatPer !== 'level' && f.repeatPer !== 'project';

export function GeneratorWizard({ open, onClose, onDone }) {
  const { db, update, setSession, user, rd, log, toast } = useApp();
  const [lib] = useState(loadLibrary);
  const [step, setStep] = useState(0);
  const [info, setInfo] = useState({ name: '', start: rd, workDays: [1, 2, 3, 4, 5, 6] });
  const [levelsText, setLevelsText] = useState('L1\nL2');
  const [picked, setPicked] = useState([]);
  const [inst, setInst] = useState({});
  const [qty, setQty] = useState({});
  const [edited, setEdited] = useState({});
  const [crews, setCrews] = useState({});
  const [off, setOff] = useState([]);
  const [errors, setErrors] = useState([]);
  const levels = levelsText.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  const F = (id) => lib.fragnets.find((f) => f.id === id);

  const instKeys = (fid) => {
    const f = F(fid);
    const i = inst[fid] || {};
    if (f.repeatPer === 'project') return [{ key: 'P', label: 'Project' }];
    const out = [];
    if (usesLevels(f)) for (const lv of i.levels || []) out.push({ key: lv, label: lv });
    if (usesLabels(f)) for (const l of i.labelled || []) out.push({ key: l.key, label: l.label });
    return out;
  };
  const selection = useMemo(
    () =>
      picked.map((fid) => {
        const f = F(fid);
        const i = inst[fid] || {};
        const keys = instKeys(fid).map((k) => k.key);
        const q = {};
        for (const k of keys) q[k] = { ...f.sampleQuantities, ...((qty[fid] || {})[k] || {}) };
        return {
          fragnetId: fid,
          levels: usesLevels(f) ? (i.levels || []).filter((lv) => levels.includes(lv)) : undefined,
          labelled: usesLabels(f) ? i.labelled || [] : undefined,
          quantities: q,
          crews: crews[fid] || {},
          wetArea: i.wetArea || {},
        };
      }),
    [picked, inst, qty, crews, levelsText],
  );
  const preview = useMemo(() => (step >= 4 ? generate({ library: lib, levels, selection, crossLinkOff: off }) : null), [step, selection, off]);

  if (!open) return null;
  const reset = () => {
    setStep(0);
    setErrors([]);
  };
  const close = () => {
    reset();
    onClose();
  };

  const stepErrors = () => {
    if (step === 0) {
      const e = validateSelection({ levels, selection: [] });
      if (!info.name.trim()) e.unshift('Enter a name for the new project.');
      if (!info.start) e.unshift('Enter a start date.');
      if (!info.workDays.length) e.push('Tick at least one working day.');
      return e;
    }
    if (step === 1 && !picked.length) return ['Pick at least one fragnet.'];
    if (step === 2) {
      const e = [];
      for (const fid of picked) if (!instKeys(fid).length) e.push(`${fid}: tick at least one level or add an instance, or go back and untick the fragnet.`);
      return e;
    }
    if (step === 3) return validateSelection({ levels, selection });
    return [];
  };
  const next = () => {
    const e = stepErrors();
    setErrors(e);
    if (!e.length) setStep(step + 1);
  };

  const doGenerate = () => {
    const args = { library: lib, info, levels, selection, crossLinkOff: off, by: user.name, rd };
    const trial = createGeneratedProject(JSON.parse(JSON.stringify(db)), args);
    if (!trial.ok) {
      setErrors(trial.errors);
      return;
    }
    update((d) => {
      createGeneratedProject(d, args);
    });
    setSession({ pid: trial.pid });
    log('Schedule generated from fragnets', 'Schedule', trial.pid, '—', `${trial.report.activityCount} activities`);
    toast('success', `Created ${info.name} with ${trial.report.activityCount} activities.`);
    onDone({ ...trial.report, finishDate: trial.plan.finishDate, finish: trial.plan.finish, name: info.name, errors: trial.plan.errors, warnings: trial.plan.warnings });
    reset();
  };

  const setQ = (fid, key, qk, v) => {
    setQty({ ...qty, [fid]: { ...(qty[fid] || {}), [key]: { ...((qty[fid] || {})[key] || {}), [qk]: v } } });
    setEdited({ ...edited, [`${fid}|${key}|${qk}`]: true });
  };
  const setC = (fid, key, code, v) => setCrews({ ...crews, [fid]: { ...(crews[fid] || {}), [key]: { ...((crews[fid] || {})[key] || {}), [code]: v } } });
  const setI = (fid, patch) => setInst({ ...inst, [fid]: { ...(inst[fid] || {}), ...patch } });

  const byCat = {};
  for (const f of lib.fragnets) (byCat[f.category] = byCat[f.category] || []).push(f);

  const body = () => {
    if (step === 0)
      return (
        <div className="grid sm:grid-cols-2 gap-3">
          <Input label="New project name" req value={info.name} onChange={(v) => setInfo({ ...info, name: v })} placeholder="e.g. Three-storey retrofit test" />
          <Input label="Project start date" type="date" req value={info.start} onChange={(v) => setInfo({ ...info, start: v })} />
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-medium mb-1">Working days</legend>
            <div className="flex flex-wrap gap-3">
              {DAYS.map(([n, l]) => (
                <Check
                  key={n}
                  label={l}
                  checked={info.workDays.includes(n)}
                  onChange={() => setInfo({ ...info, workDays: info.workDays.includes(n) ? info.workDays.filter((x) => x !== n) : [...info.workDays, n] })}
                />
              ))}
            </div>
          </fieldset>
          <label className="sm:col-span-2 text-sm">
            <span className="font-medium">Levels, bottom to top (one per line)</span>
            <textarea
              className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
              rows={4}
              value={levelsText}
              onChange={(e) => setLevelsText(e.target.value)}
              aria-label="Levels, bottom to top"
            />
            <span className="text-xs text-sub">Use short codes such as GF, L2, L3, ROOF. Level chains link each level to the one above it.</span>
          </label>
        </div>
      );
    if (step === 1)
      return (
        <div className="space-y-3">
          {Object.entries(byCat).map(([cat, list]) => (
            <fieldset key={cat}>
              <legend className="font-cond font-semibold text-navy">{cat}</legend>
              <div className="grid sm:grid-cols-2 gap-1">
                {list.map((f) => (
                  <label key={f.id} className="flex items-start gap-2 text-sm py-1">
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-[#1769AA]"
                      checked={picked.includes(f.id)}
                      onChange={() => setPicked(picked.includes(f.id) ? picked.filter((x) => x !== f.id) : [...picked, f.id])}
                    />
                    <span>
                      <span className="font-semibold">{f.id}</span> {f.name}
                      <span className="block text-xs text-sub">
                        {f.activities.length} activities · repeats per {f.repeatPer} {isTemplate(f) ? `· from MS Project (${f.source.file})` : f.reviewed ? '· reviewed' : '· draft rates'}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      );
    if (step === 2)
      return (
        <div className="space-y-4">
          {picked.map((fid) => {
            const f = F(fid);
            const i = inst[fid] || {};
            return (
              <div key={fid} className="border border-line rounded-lg p-3 space-y-2">
                <div className="font-semibold">
                  {fid} {f.name} <span className="text-xs text-sub font-normal">repeats per {f.repeatPer}</span>
                </div>
                {f.repeatPer === 'project' && <p className="text-sm text-sub">One instance for the whole project.</p>}
                {usesLevels(f) && (
                  <div className="flex flex-wrap gap-3">
                    {levels.map((lv) => (
                      <Check
                        key={lv}
                        label={lv}
                        checked={(i.levels || []).includes(lv)}
                        onChange={() => setI(fid, { levels: (i.levels || []).includes(lv) ? i.levels.filter((x) => x !== lv) : [...(i.levels || []), lv] })}
                      />
                    ))}
                    <Btn size="sm" onClick={() => setI(fid, { levels: [...levels] })}>
                      All levels
                    </Btn>
                  </div>
                )}
                {usesLabels(f) && (
                  <div className="space-y-2">
                    {(i.labelled || []).map((l, n) => (
                      <div key={l.key} className="grid grid-cols-[1fr_8rem_auto] gap-2 items-end">
                        <Input
                          label={`Instance ${n + 1} label`}
                          value={l.label}
                          onChange={(v) => setI(fid, { labelled: i.labelled.map((x) => (x.key === l.key ? { ...x, label: v } : x)) })}
                        />
                        <label className="text-sm">
                          <span className="font-medium">Level tag</span>
                          <select
                            className="mt-1 w-full rounded-lg border border-line px-2 py-2 text-sm"
                            value={l.levelTag || ''}
                            onChange={(e) => setI(fid, { labelled: i.labelled.map((x) => (x.key === l.key ? { ...x, levelTag: e.target.value || null } : x)) })}
                          >
                            <option value="">None</option>
                            {levels.map((lv) => (
                              <option key={lv}>{lv}</option>
                            ))}
                          </select>
                        </label>
                        <Btn size="sm" icon="Trash2" onClick={() => setI(fid, { labelled: i.labelled.filter((x) => x.key !== l.key) })} aria-label={`Remove instance ${n + 1}`} />
                        {fid === 'F27-WPRF' && (
                          <div className="col-span-3">
                            <Check
                              label="Wet area (toilets, kitchens): tiling on this level waits for waterproofing"
                              checked={!!(i.wetArea || {})[l.key]}
                              onChange={(v) => setI(fid, { wetArea: { ...(i.wetArea || {}), [l.key]: v } })}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                    <Btn
                      size="sm"
                      icon="Plus"
                      onClick={() => {
                        const n = (i.labelled || []).length + 1;
                        setI(fid, { labelled: [...(i.labelled || []), { key: `${fid.split('-')[0]}-${n}`, label: `${f.repeatPer.replace('level or ', '')} ${n}`, levelTag: null }] });
                      }}
                    >
                      Add {f.repeatPer.replace('level or ', '')}
                    </Btn>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    if (step === 3)
      return (
        <div className="space-y-4">
          <Notice tone="orange" icon="TriangleAlert">
            Quantities are pre-filled with the library's <strong>sample</strong> values. Replace them with the project's quantities. Fields still showing
            sample values are marked "Sample". A blank or 0 quantity turns that activity into a 0-day milestone.
          </Notice>
          {picked.map((fid) => {
            const f = F(fid);
            const qKeys = [...new Set(f.activities.filter((a) => a.mode === 'rate').map((a) => a.quantityKey))];
            const rateActs = f.activities.filter((a) => a.mode === 'rate');
            return instKeys(fid).map(({ key, label }) => (
              <div key={`${fid}@${key}`} className="border border-line rounded-lg p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  {fid} {f.name} — {label} <DraftBadge f={f} />
                </div>
                {qKeys.length === 0 && <p className="text-sm text-sub">All activities have fixed durations. No quantities needed.</p>}
                <div className="grid sm:grid-cols-3 gap-2">
                  {qKeys.map((qk) => {
                    const unit = f.activities.find((a) => a.quantityKey === qk).unit;
                    const v = ((qty[fid] || {})[key] || {})[qk];
                    const isSample = !edited[`${fid}|${key}|${qk}`];
                    return (
                      <div key={qk}>
                        <Input label={`${qk} (${unit})`} type="number" min={0} value={v ?? f.sampleQuantities[qk]} onChange={(x) => setQ(fid, key, qk, x)} />
                        {isSample && <Chip tone="orange">Sample</Chip>}
                      </div>
                    );
                  })}
                </div>
                {rateActs.length > 0 && (
                  <details>
                    <summary className="text-sm cursor-pointer text-brand">Crews per activity</summary>
                    <div className="grid sm:grid-cols-4 gap-2 mt-2">
                      {rateActs.map((a) => (
                        <Input
                          key={a.code}
                          label={`${a.code} crews (default ${a.defaultCrews})`}
                          type="number"
                          min={1}
                          step={1}
                          value={((crews[fid] || {})[key] || {})[a.code] ?? a.defaultCrews}
                          onChange={(x) => setC(fid, key, a.code, x)}
                        />
                      ))}
                    </div>
                  </details>
                )}
              </div>
            ));
          })}
        </div>
      );
    if (step === 4 && preview) {
      const cal = makeCalendar({ workDays: info.workDays });
      const anyDraft = preview.report.draft;
      const c = preview.report.linkCounts;
      return (
        <div className="space-y-3">
          {anyDraft && (
            <Notice tone="orange" icon="TriangleAlert">
              {DRAFT_TEXT}: durations use draft planning rates until Hanny reviews them.
            </Notice>
          )}
          <p className="text-sm">
            <strong>{preview.report.activityCount}</strong> activities in <strong>{preview.report.instances.length}</strong> instances;{' '}
            <strong>{c.internal + c.chain + c.cross + c.wildcard}</strong> links ({c.internal} internal, {c.chain} level chain, {c.cross} cross-link,{' '}
            {c.wildcard} wildcard). {preview.report.notApplicable.length} activities become 0-day milestones (quantity blank or 0).
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-pg">
                <tr className="text-left">
                  <th className="px-2 py-1">Instance</th>
                  <th className="px-2 py-1">Activities</th>
                  <th className="px-2 py-1">Duration on its own (wd)</th>
                </tr>
              </thead>
              <tbody>
                {buildInstances({ library: lib, selection }).map((i) => {
                  const { activities } = generateActivities(lib, [i]);
                  const r = computeCPM({ activities, calendar: cal, projectStart: info.start });
                  return (
                    <tr key={`${i.fragnetId}@${i.instanceKey}`} className="border-t border-line">
                      <td className="px-2 py-1">
                        {i.fragnetId} — {i.label}
                      </td>
                      <td className="px-2 py-1">{activities.length}</td>
                      <td className="px-2 py-1">{r.ok ? r.finish : 'error'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <fieldset>
            <legend className="font-semibold text-sm mb-1">Suggested cross-links (untick to leave one out)</legend>
            <ul className="space-y-1">
              {lib.crossLinks.map((l) => {
                const id = crossLinkId(l);
                const skip = preview.report.skipped.find((s) => s.link === id && s.reason !== 'unticked by the user');
                return (
                  <li key={id} className="text-sm">
                    <label className={`flex items-start gap-2 ${skip ? 'text-sub' : ''}`}>
                      <input
                        type="checkbox"
                        className="mt-0.5 accent-[#1769AA]"
                        disabled={!!skip}
                        checked={!skip && !off.includes(id)}
                        onChange={() => setOff(off.includes(id) ? off.filter((x) => x !== id) : [...off, id])}
                      />
                      <span>
                        {l.from} → {l.to} ({l.type}
                        {lagText(l.lagWd)}
                        {l.scope ? `, ${l.scope}` : ''}){skip ? ` — skipped: ${skip.reason}` : l.note ? ` — ${l.note}` : ''}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        </div>
      );
    }
    return (
      <div className="space-y-3">
        <p className="text-sm">
          This creates a new draft project, <strong>{info.name}</strong>, starting {fmtD(info.start)}. Existing projects are not changed. The schedule goes
          through the schedule checks and the CPM engine, and you can edit anything afterwards.
        </p>
        {preview && preview.report.draft && <Chip tone="orange">{DRAFT_TEXT}</Chip>}
      </div>
    );
  };

  return (
    <Modal
      open
      onClose={close}
      title="Generate schedule from fragnets"
      icon="Wand2"
      size="xl"
      subtitle={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}
      footer={
        <div className="flex flex-wrap items-center gap-2 w-full">
          <Btn onClick={close}>Cancel</Btn>
          <span className="ml-auto" />
          {step > 0 && (
            <Btn icon="ArrowLeft" onClick={() => (setErrors([]), setStep(step - 1))}>
              Back
            </Btn>
          )}
          {step < STEPS.length - 1 ? (
            <Btn v="primary" icon="ArrowRight" onClick={next}>
              Next
            </Btn>
          ) : (
            <Btn v="primary" icon="Wand2" onClick={doGenerate}>
              Generate draft project
            </Btn>
          )}
        </div>
      }
    >
      <ol className="flex flex-wrap gap-1 mb-3 text-xs">
        {STEPS.map((s, n) => (
          <li key={s} className={`rounded px-2 py-0.5 border ${n === step ? 'bg-brand text-white border-brand' : n < step ? 'bg-sky2 border-blue-200' : 'border-line text-sub'}`}>
            {n + 1}. {s}
          </li>
        ))}
      </ol>
      {errors.length > 0 && (
        <Notice tone="red" icon="OctagonX" className="mb-3">
          <ul className="list-disc ml-4">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Notice>
      )}
      {body()}
    </Modal>
  );
}

export function GenerationReport({ report, onClose }) {
  if (!report) return null;
  const c = report.linkCounts;
  return (
    <Modal open onClose={onClose} title="Generation report" icon="ClipboardList" size="lg" subtitle={report.name}>
      <div className="space-y-3 text-sm">
        {report.draft && <Notice tone="orange" icon="TriangleAlert">{DRAFT_TEXT}</Notice>}
        <p>
          <strong>{report.activityCount}</strong> activities in {report.instances.length} instances. Links: {c.internal} internal, {c.chain} level chain,{' '}
          {c.cross} cross-link, {c.wildcard} wildcard ({c.internal + c.chain + c.cross + c.wildcard} total).
        </p>
        <p>
          <Icon n="Flag" s={14} className="inline" /> Project finish: working day {report.finish} ({fmtD(report.finishDate)}).
        </p>
        <p>
          Schedule check: {report.errors.length} errors, {report.warnings.length} warnings.
        </p>
        {report.notApplicable.length > 0 && <p>0-day milestones (quantity blank or 0): {report.notApplicable.join(', ')}</p>}
        {report.skipped.length > 0 && (
          <div>
            <strong>Links skipped</strong>
            <ul className="list-disc ml-5">
              {report.skipped.map((s) => (
                <li key={s.link}>
                  {s.link}: {s.reason}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  );
}
