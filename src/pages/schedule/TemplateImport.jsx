/* PMS — MS Project template import and re-read, with the report shown before anything is saved
 * (templates design §7.5, goal 4). Administrator and Project Manager only (the library screen checks).
 */
import { useRef, useState } from 'react';
import { Btn, Chip, Icon, Modal, Notice, useApp } from '../../components/ui';
import { importTemplates, reReadTemplates } from '../../lib/fragnets/templates';

const LINK_ORDER = ['FS', 'SS', 'FF', 'SF'];

function FileReport({ r }) {
  if (r.errors)
    return (
      <Notice tone="red" icon="CircleX">
        <strong>{r.fileName}:</strong> {r.errors.join(' ')}
      </Notice>
    );
  const warnings = r.issues.filter((i) => i.severity === 'warning');
  return (
    <section className="space-y-3">
      <h3 className="font-cond font-semibold text-navy text-lg flex items-center gap-2">
        <Icon n="FileCode2" s={18} />
        {r.fileName}
      </h3>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
        {[
          ['Pieces', r.pieces.length],
          ['Activities', r.activityCount],
          ['Links', LINK_ORDER.map((t) => `${t} ${r.links[t] || 0}`).join(' · ')],
          ['Links between pieces', r.crossLinks],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-pg px-3 py-2">
            <dt className="text-xs text-sub">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <ul className="text-sm space-y-1">
        {r.pieces.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{p.id}</span> {p.name} <span className="text-sub">· {p.activities} activities</span>
            {p.replaced ? <Chip tone="blue">Replaces the stored piece, keeping your edits</Chip> : <Chip tone="navy">New</Chip>}
          </li>
        ))}
      </ul>
      <p className="text-xs text-sub">
        Pieces repeat per level or area with no level chain; set this per piece in the library. Links between pieces are suggested for the same level;
        change the scope per link. Constraint dates are kept as working days from the template start, and dated from each project's start when a
        schedule is generated.
      </p>
      {(r.removed.length > 0 || r.removedPieces.length > 0 || r.dropped.length > 0) && (
        <Notice tone="orange" icon="TriangleAlert">
          <strong>No longer in the file:</strong>
          <ul className="list-disc ml-5">
            {r.removedPieces.map((id) => (
              <li key={id}>Piece {id} (removed from the library)</li>
            ))}
            {r.removed.map((x) => (
              <li key={`${x.piece}:${x.code}`}>
                {x.piece}:{x.code} {x.name}
              </li>
            ))}
            {r.dropped.map((x) => (
              <li key={x}>Dropped {x}</li>
            ))}
          </ul>
          Schedules already generated keep their copy.
        </Notice>
      )}
      {warnings.length > 0 ? (
        <div>
          <h4 className="font-semibold text-sm mb-1">
            {warnings.length} item{warnings.length > 1 ? 's' : ''} to check
          </h4>
          <ul className="text-sm divide-y divide-line border border-line rounded-lg">
            {warnings.map((w, i) => (
              <li key={i} className="px-3 py-2 flex gap-2">
                <Icon n="TriangleAlert" s={16} className="text-amber-600 shrink-0 mt-0.5" />
                <span>{w.message}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Notice tone="green" icon="CircleCheck">
          Everything in the file was imported as it is.
        </Notice>
      )}
    </section>
  );
}

/** Buttons + report dialog. onSave(nextLib) stores the library. */
export function TemplateImport({ lib, onSave }) {
  const { user, rd, log, toast } = useApp();
  const fileRef = useRef(null);
  const [pending, setPending] = useState(null); // { kind, lib, reports, fileName }
  const stored = Object.keys(lib.templateFiles || {});

  const onFile = async (file) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    let text;
    try {
      text = await file.text();
    } catch (e) {
      toast('error', `${file.name} could not be read. Choose the file again.`);
      return;
    }
    const r = importTemplates(lib, { fileName: file.name, text }, { by: user.name, at: rd });
    if (!r.ok) {
      setPending({ kind: 'error', reports: [{ fileName: file.name, errors: r.errors }] });
      return;
    }
    setPending({ kind: 'import', lib: r.lib, reports: [r.report], fileName: file.name });
  };
  const reRead = () => {
    const r = reReadTemplates(lib, { by: user.name, at: rd });
    setPending({ kind: 'reread', lib: r.lib, reports: r.reports });
  };
  const save = () => {
    onSave(pending.lib);
    if (pending.kind === 'import') {
      log('MS Project template imported', 'Schedule', pending.fileName, '—', `${pending.reports[0].pieces.length} pieces, ${pending.reports[0].activityCount} activities`);
      toast('success', `Imported ${pending.fileName}. Library is now version ${pending.lib.current}.`);
    } else {
      log('MS Project templates re-read', 'Schedule', 'Library', lib.current, pending.lib.current);
      toast('success', `Re-read ${pending.reports.length} stored template file(s). Library is now version ${pending.lib.current}.`);
    }
    setPending(null);
  };

  return (
    <>
      <Btn size="sm" icon="FileUp" onClick={() => fileRef.current && fileRef.current.click()}>
        Import MS Project template (XML)
      </Btn>
      <input
        ref={fileRef}
        type="file"
        accept=".xml,application/xml,text/xml"
        className="sr-only"
        aria-label="Choose an MS Project XML template"
        onChange={(e) => onFile(e.target.files[0])}
      />
      {stored.length > 0 && (
        <Btn size="sm" icon="RefreshCw" onClick={reRead} title="Run the import rules again on the stored template files">
          Re-read stored templates ({stored.length})
        </Btn>
      )}
      {pending && (
        <Modal
          open
          size="lg"
          onClose={() => setPending(null)}
          icon={pending.kind === 'error' ? 'CircleX' : 'FileCode2'}
          title={pending.kind === 'error' ? 'The template could not be imported' : pending.kind === 'import' ? 'Check the import before saving' : 'Re-read stored templates'}
          subtitle={pending.kind === 'error' ? null : 'Nothing is saved until you confirm.'}
          footer={
            pending.kind === 'error' ? (
              <Btn onClick={() => setPending(null)}>Close</Btn>
            ) : (
              <>
                <Btn onClick={() => setPending(null)}>Cancel</Btn>
                <Btn v="primary" icon="Check" onClick={save}>
                  {pending.kind === 'import' ? 'Add to library' : 'Save re-read pieces'}
                </Btn>
              </>
            )
          }
        >
          <div className="space-y-6">
            {pending.kind === 'error' && (
              <p className="text-sm">In MS Project use File → Save As and choose "XML Format (*.xml)", then import that file.</p>
            )}
            {pending.reports.map((r) => (
              <FileReport key={r.fileName} r={r} />
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
