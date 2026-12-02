/* PMS — fragnet library screen (generator brief §G5.1, §G7; design D3, D14).
 * Rates are shown as drafts until Hanny marks a fragnet reviewed. Only Administrator and
 * Project Manager can edit rates or mark a fragnet reviewed.
 */
import { useMemo, useState } from 'react';
import { fmtD } from '../../lib/core';
import { Btn, Card, Chip, FormModal, Icon, Notice, SearchBox, useApp } from '../../components/ui';
import { loadLibrary, saveLibrary, resetLibrary, editRate, markReviewed } from '../../lib/fragnets/library';
import { rangeWarning } from '../../lib/fragnets/regenerate';
import seedJson from '../../data/pms_fragnets_v0.1.json';

export const DRAFT_TEXT = 'Draft rates – not yet reviewed';
export const LIB_EDITORS = ['admin', 'pm'];

export function DraftBadge({ f }) {
  if (f.reviewed)
    return (
      <Chip tone="blue">
        <Icon n="BadgeCheck" s={12} />
        Reviewed by {f.reviewedBy} on {fmtD(f.reviewedAt)}
      </Chip>
    );
  return (
    <Chip tone="orange">
      <Icon n="TriangleAlert" s={12} />
      {DRAFT_TEXT}
    </Chip>
  );
}

const seedRate = (fid, code) => {
  const f = seedJson.fragnets.find((x) => x.id === fid);
  const a = f && f.activities.find((x) => x.code === code);
  return a ? a.ratePerCrewDay : null;
};

export function FragnetLibrary() {
  const { session, user, log, toast, confirm, rd } = useApp();
  const [lib, setLib] = useState(loadLibrary);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState({});
  const [edit, setEdit] = useState(null);
  const canEdit = LIB_EDITORS.includes(session.role);
  const isAdmin = session.role === 'admin';
  const commit = (next) => {
    setLib(next);
    if (!saveLibrary(next)) toast('warning', 'This browser could not save the library. Changes last until the page is closed.');
  };
  const cats = useMemo(() => {
    const out = {};
    for (const f of lib.fragnets)
      if (!q || `${f.id} ${f.name} ${f.activities.map((a) => a.name).join(' ')}`.toLowerCase().includes(q.toLowerCase()))
        (out[f.category] = out[f.category] || []).push(f);
    return out;
  }, [lib, q]);
  const reviewed = lib.fragnets.filter((f) => f.reviewed).length;

  const saveEdit = (v) => {
    const { f, a } = edit;
    const patch = a.mode === 'rate' ? { ratePerCrewDay: Number(v.rate), defaultCrews: Number(v.crews) } : { durationWd: Number(v.dur) };
    const next = editRate(lib, f.id, a.code, patch, user.name, rd);
    commit(next);
    log('Fragnet rate changed', 'Schedule', `${f.id}:${a.code}`, a.mode === 'rate' ? `${a.ratePerCrewDay}/crew-day, ${a.defaultCrews} crews` : `${a.durationWd} wd`, a.mode === 'rate' ? `${v.rate}/crew-day, ${v.crews} crews` : `${v.dur} wd`);
    toast('success', `Saved. Library is now version ${next.current}.`);
    setEdit(null);
  };
  const review = async (f) => {
    const ok = await confirm({
      title: `Mark ${f.id} as reviewed?`,
      message: `This records that ${user.name} reviewed the rates, crews, fixed durations and links of "${f.name}". The draft badge will be removed for this fragnet.`,
      ok: 'Mark reviewed',
    });
    if (!ok) return;
    commit(markReviewed(lib, f.id, user.name, rd));
    log('Fragnet marked reviewed', 'Schedule', f.id, 'Draft', 'Reviewed');
    toast('success', `${f.id} marked as reviewed.`);
  };
  const reset = async () => {
    const ok = await confirm({
      title: 'Reset the fragnet library?',
      message: 'This restores library v0.1 from the file and removes every rate edit and review mark made in this browser. It cannot be undone.',
      ok: 'Reset library',
      danger: true,
    });
    if (!ok) return;
    commit(resetLibrary());
    log('Fragnet library reset', 'Schedule', 'Library', lib.current, '0.1-draft');
    toast('success', 'Fragnet library reset to v0.1.');
  };

  return (
    <div className="space-y-4">
      <Notice tone="orange" icon="TriangleAlert">
        <strong>{lib.name} {lib.current}.</strong> {lib.status} {reviewed} of {lib.fragnets.length} fragnets reviewed.
      </Notice>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search fragnets or activities" label="Search fragnets" className="w-full sm:w-72" />
        <span className="text-sm text-sub">
          Duration = ceil(quantity ÷ (rate × crews)), minimum 1 working day. Crew-day = 8 working hours. Range warning outside 0.6×–1.5× of the library
          rate.
        </span>
        {isAdmin && (
          <Btn v="danger" size="sm" icon="RotateCcw" onClick={reset} className="ml-auto">
            Reset library
          </Btn>
        )}
      </div>
      {!canEdit && <p className="text-sm text-sub">Only the Administrator and Project Manager can edit rates or mark fragnets reviewed.</p>}
      {Object.entries(cats).map(([cat, list]) => (
        <section key={cat} className="space-y-2">
          <h3 className="font-cond font-semibold text-navy text-lg">{cat}</h3>
          {list.map((f) => {
            const links = lib.crossLinks.filter((l) => String(l.from).startsWith(f.id + ':') || String(l.to).startsWith(f.id + ':'));
            const isOpen = open[f.id];
            return (
              <Card key={f.id} bodyClass="p-0">
                <button
                  type="button"
                  className="w-full flex flex-wrap items-center gap-2 px-4 py-3 text-left hover:bg-pg"
                  onClick={() => setOpen({ ...open, [f.id]: !isOpen })}
                  aria-expanded={!!isOpen}
                >
                  <Icon n={isOpen ? 'ChevronDown' : 'ChevronRight'} s={16} />
                  <span className="font-semibold text-navy">{f.id}</span>
                  <span>{f.name}</span>
                  <span className="text-xs text-sub">
                    {f.activities.length} activities · repeats per {f.repeatPer}
                  </span>
                  <span className="ml-auto">
                    <DraftBadge f={f} />
                  </span>
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 space-y-3">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-pg">
                          <tr className="text-left">
                            {['Code', 'Activity', 'Duration rule', 'Crew', 'Predecessors', ''].map((h) => (
                              <th key={h} className="px-2 py-1.5 font-semibold whitespace-nowrap">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {f.activities.map((a) => {
                            const sr = a.mode === 'rate' ? seedRate(f.id, a.code) : null;
                            const warn = a.mode === 'rate' && sr && rangeWarning(a.ratePerCrewDay, sr);
                            return (
                              <tr key={a.code} className="border-t border-line align-top">
                                <td className="px-2 py-1.5 font-semibold">{a.code}</td>
                                <td className="px-2 py-1.5">{a.name}</td>
                                <td className="px-2 py-1.5 whitespace-nowrap">
                                  {a.mode === 'rate' ? (
                                    <>
                                      {a.ratePerCrewDay} {a.unit}/crew-day × {a.defaultCrews} crew{a.defaultCrews > 1 ? 's' : ''}
                                      {warn && (
                                        <span className="ml-1 text-amber-700 font-semibold" title={`Outside 0.6×–1.5× of the v0.1 rate (${sr})`}>
                                          <Icon n="TriangleAlert" s={12} className="inline" /> range
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <span title={a.basis || ''} className="underline decoration-dotted">
                                      Fixed {a.durationWd} wd{a.durationWd === 0 ? ' (milestone)' : ''}
                                    </span>
                                  )}
                                  {a.basis ? <div className="text-xs text-sub whitespace-normal">Basis: {a.basis}</div> : null}
                                </td>
                                <td className="px-2 py-1.5 text-xs">{a.crew || '—'}</td>
                                <td className="px-2 py-1.5 text-xs whitespace-nowrap">
                                  {(a.predecessors || []).map((p) => `${p.activity} ${p.type}+${p.lagWd}`).join('; ') || '—'}
                                </td>
                                <td className="px-2 py-1.5">
                                  {canEdit && (
                                    <Btn size="sm" icon="Pencil" onClick={() => setEdit({ f, a })} aria-label={`Edit ${f.id} ${a.code}`}>
                                      Edit
                                    </Btn>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {f.levelChain && (
                      <p className="text-sm">
                        <strong>Level chain:</strong> {f.levelChain.from} on level n → {f.levelChain.to} on level n+1, {f.levelChain.type}+{f.levelChain.lagWd}
                      </p>
                    )}
                    {links.length > 0 && (
                      <div className="text-sm">
                        <strong>Suggested cross-links:</strong>
                        <ul className="list-disc ml-5">
                          {links.map((l) => (
                            <li key={`${l.from}>${l.to}`}>
                              {l.from} → {l.to} ({l.type}+{l.lagWd}
                              {l.scope ? `, ${l.scope}` : ''}){l.note ? ` — ${l.note}` : ''}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {f.notes && <Notice tone="blue">{f.notes}</Notice>}
                    {canEdit && !f.reviewed && (
                      <Btn size="sm" icon="BadgeCheck" onClick={() => review(f)}>
                        Mark reviewed
                      </Btn>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </section>
      ))}
      {edit && (
        <FormModal
          open
          onClose={() => setEdit(null)}
          title={`Edit ${edit.f.id}:${edit.a.code}`}
          icon="Pencil"
          intro={
            <Notice tone="orange" icon="TriangleAlert">
              Rates are planning assumptions. Change them only from Hanny's review or approved project data. Saving creates a new library version; existing
              schedules keep the rate they were generated with.
            </Notice>
          }
          fields={
            edit.a.mode === 'rate'
              ? [
                  { k: 'rate', label: `Rate (${edit.a.unit} per crew-day)`, type: 'number', req: true, min: 0.01, step: 'any' },
                  { k: 'crews', label: 'Default crews', type: 'number', req: true, min: 1, step: 1 },
                ]
              : [{ k: 'dur', label: 'Fixed duration (working days)', type: 'number', req: true, min: 0, step: 1, hint: edit.a.basis ? `Basis: ${edit.a.basis}` : void 0 }]
          }
          initial={edit.a.mode === 'rate' ? { rate: edit.a.ratePerCrewDay, crews: edit.a.defaultCrews } : { dur: edit.a.durationWd }}
          validate={(v) => {
            const e = {};
            if (edit.a.mode === 'rate') {
              if (!Number.isInteger(Number(v.crews)) || Number(v.crews) < 1) e.crews = 'Enter a whole number of crews, 1 or more.';
              const sr = seedRate(edit.f.id, edit.a.code);
              if (sr && rangeWarning(v.rate, sr))
                toast('warning', `${v.rate} is outside 0.6×–1.5× of the v0.1 rate (${sr}). Check the value before saving.`);
            } else if (!Number.isInteger(Number(v.dur)) || Number(v.dur) < 0) e.dur = 'Enter a whole number of working days, 0 or more.';
            return e;
          }}
          onSubmit={saveEdit}
          submitLabel="Save as new version"
        />
      )}
    </div>
  );
}
