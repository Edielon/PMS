/* PMS — Project Monitoring System. Corrective-action form, tracker (table and Kanban) and action panel. */
import { NotYet, NotYetButton } from '../components/NotYet';
import { useEffect, useState } from 'react';
import { CA_STATUS, PEOPLE, PEOPLE_LIST, PRIORITIES, ST, addDays, fmtD, fmtDT, nextId, num, validDate } from '../lib/core';
import {
  Btn,
  DL,
  FilterSelect,
  FormModal,
  Icon,
  Input,
  Modal,
  Notice,
  PageHead,
  ProgressBar,
  SearchBox,
  Select,
  StatusBadge,
  Table,
  TextArea,
  Toolbar,
  caSt,
  prioSt,
  useApp,
} from '../components/ui';
import { RecLink, recordName, refOf } from './Dashboard';

export function CAFormModal({ prefill, onClose }) {
  const { C, db, update, toast, log, user, rd, guard } = useApp();
  const options = [
    ...C.acts.map((a) => ({
      v: a.id,
      l: `${a.id} ${a.name}`,
    })),
    ...C.procs.map((p) => ({
      v: p.id,
      l: `${p.id} ${p.item}`,
    })),
    ...C.costs.map((c) => ({
      v: c.id,
      l: `${c.code} ${c.desc}`,
    })),
    ...C.risks.map((r) => ({
      v: r.id,
      l: `${r.id} ${r.title}`,
    })),
  ];
  return (
    <FormModal
      open
      onClose={onClose}
      size="lg"
      title="Assign corrective action"
      icon="Wrench"
      submitLabel="Assign corrective action"
      intro={
        prefill.alert ? (
          <Notice tone="orange" icon="Bell">
            <b>Source alert:</b> {prefill.alert}
          </Notice>
        ) : null
      }
      initial={{
        source: prefill.source || 'Schedule',
        related: prefill.related || '',
        alert: prefill.alert || '',
        problem: prefill.problem || '',
        action: prefill.action || '',
        assignee: prefill.assignee || PEOPLE.pe,
        priority: prefill.priority || 'Medium',
        start: rd,
        due: addDays(rd, 7),
        status: 'Open',
        notes: '',
      }}
      validate={(v) =>
        validDate(v.due) && validDate(v.start) && v.due < v.start
          ? {
              due: 'Due date must be on or after the start date.',
            }
          : {}
      }
      fields={[
        {
          k: 'source',
          label: 'Source module',
          type: 'select',
          req: true,
          options: ['Schedule', 'Cost', 'Procurement', 'Risks and Issues', 'Documents', 'Site'],
        },
        {
          k: 'related',
          label: 'Related record',
          type: 'select',
          req: true,
          options,
        },
        {
          k: 'problem',
          label: 'Problem',
          type: 'textarea',
          req: true,
          rows: 2,
        },
        {
          k: 'action',
          label: 'Required action',
          type: 'textarea',
          req: true,
          rows: 2,
        },
        {
          k: 'assignee',
          label: 'Responsible person',
          type: 'select',
          req: true,
          options: PEOPLE_LIST,
        },
        {
          k: 'priority',
          label: 'Priority',
          type: 'select',
          req: true,
          options: PRIORITIES,
        },
        {
          k: 'start',
          label: 'Start date',
          type: 'date',
          req: true,
        },
        {
          k: 'due',
          label: 'Due date',
          type: 'date',
          req: true,
        },
        {
          k: 'status',
          label: 'Status',
          type: 'select',
          req: true,
          options: ['Open', 'Planned', 'In Progress'],
        },
        {
          k: 'notes',
          label: 'Notes',
          type: 'textarea',
          rows: 2,
        },
      ]}
      onSubmit={(v) => {
        if (!guard('Actions', 'c')) return;
        const id = nextId(db.actions, 'CA-');
        update((d) => {
          d.actions.push({
            id,
            pid: C.P.id,
            source: v.source,
            related: v.related,
            alert: v.alert || prefill.alert || '',
            problem: v.problem,
            action: v.action,
            assignee: v.assignee,
            priority: v.priority,
            start: v.start,
            due: v.due,
            status: v.status,
            progress: 0,
            evidence: [],
            notes: v.notes || '',
            completed: '',
            log: [
              {
                ts: Date.now(),
                by: user.name,
                text: `Assigned to ${v.assignee}; due ${fmtD(v.due)}.`,
              },
            ],
          });
        });
        log('Corrective action assigned', 'Corrective Actions', id, '\u2014', `${v.assignee}; due ${fmtD(v.due)}`);
        toast('success', `${id} assigned to ${v.assignee}.`);
        onClose();
      }}
    />
  );
}
export function ActionsPage() {
  const { C, update, guard, toast, confirm, log, user, intent, clearIntent, openCA, can, rd } = useApp();
  const [view, setView] = useState('table');
  const [sel, setSel] = useState(null);
  const [q, setQ] = useState('');
  const [fSt, setFSt] = useState('');
  const [fPr, setFPr] = useState('');
  const [fWho, setFWho] = useState('');
  const [fSrc, setFSrc] = useState('');
  useEffect(() => {
    if (!intent) return;
    if (intent.open) setSel(intent.open);
    clearIntent();
  }, [intent]);
  if (!C) return null;
  const rows = C.actions.filter(
    (a) =>
      (!fSt || a.eff === fSt) &&
      (!fPr || a.priority === fPr) &&
      (!fWho || a.assignee === fWho) &&
      (!fSrc || a.source === fSrc) &&
      (!q || `${a.id} ${a.action} ${a.problem} ${a.related} ${a.assignee}`.toLowerCase().includes(q.toLowerCase())),
  );
  const move = (a, status) => {
    if (!guard('Actions', 'e')) return;
    if (status === 'Overdue') {
      toast('info', 'Overdue is set automatically when the due date passes. Update the due date or status instead.');
      return;
    }
    update((d) => {
      const x = d.actions.find((y) => y.id === a.id);
      x.status = status;
      if (status === 'Completed') {
        x.progress = 100;
        x.completed = rd;
      }
      x.log.push({
        ts: Date.now(),
        by: user.name,
        text: `Status changed from ${a.eff} to ${status}.`,
      });
    });
    log('Corrective action status changed', 'Corrective Actions', a.id, a.eff, status);
    toast('success', `${a.id} moved to ${status}.`);
  };
  const cur = C.actions.find((a) => a.id === sel);
  return (
    <div>
      <PageHead
        icon="Wrench"
        title="Corrective actions"
        desc="Actions assigned from alerts in any module, with progress, evidence and history. Actions past their due date are marked Overdue automatically."
        actions={
          <>
            <div role="group" aria-label="View" className="inline-flex rounded-lg border border-line overflow-hidden">
              <button
                type="button"
                onClick={() => setView('table')}
                aria-pressed={view === 'table'}
                className={`px-3 py-2 text-sm font-semibold flex items-center gap-1 ${view === 'table' ? 'bg-navy text-white' : 'bg-white'}`}
              >
                <Icon n="Table2" s={16} />
                Table
              </button>
              <button
                type="button"
                onClick={() => setView('kanban')}
                aria-pressed={view === 'kanban'}
                className={`px-3 py-2 text-sm font-semibold flex items-center gap-1 ${view === 'kanban' ? 'bg-navy text-white' : 'bg-white'}`}
              >
                <Icon n="KanbanSquare" s={16} />
                Kanban
              </button>
            </div>
            <Btn v="primary" icon="Plus" onClick={() => openCA({})}>
              Assign corrective action
            </Btn>
          </>
        }
      />
      <Toolbar>
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Search action, record, person"
          label="Search corrective actions"
          className="w-full sm:w-72"
        />
        <FilterSelect label="Status" value={fSt} onChange={setFSt} options={CA_STATUS} />
        <FilterSelect label="Priority" value={fPr} onChange={setFPr} options={PRIORITIES} />
        <FilterSelect label="Assigned" value={fWho} onChange={setFWho} options={[...new Set(C.actions.map((a) => a.assignee))]} />
        <FilterSelect label="Source" value={fSrc} onChange={setFSrc} options={[...new Set(C.actions.map((a) => a.source))]} />
      </Toolbar>
      {view === 'table' ? (
        <Table
          caption="Corrective actions"
          rows={rows}
          onRow={(a) => setSel(a.id)}
          cols={[
            {
              k: 'id',
              label: 'Action ID',
            },
            {
              k: 'source',
              label: 'Source',
            },
            {
              k: 'related',
              label: 'Related',
              render: (a) => (
                <RecLink
                  refObj={
                    refOf(C, a.related) || {
                      type: 'ca',
                      id: a.id,
                    }
                  }
                >
                  {a.related}
                </RecLink>
              ),
            },
            {
              k: 'action',
              label: 'Required action',
              tdCls: 'min-w-[240px]',
            },
            {
              k: 'assignee',
              label: 'Assigned',
            },
            {
              k: 'priority',
              label: 'Priority',
              render: (a) => <StatusBadge st={prioSt(a.priority)} label={a.priority} />,
              sort: (a) => PRIORITIES.indexOf(a.priority),
            },
            {
              k: 'due',
              label: 'Due',
              render: (a) => (
                <span className={a.eff === 'Overdue' ? 'text-red-700 font-semibold flex items-center gap-1' : ''}>
                  {a.eff === 'Overdue' && <Icon n="Clock" s={14} />}
                  {fmtD(a.due)}
                </span>
              ),
            },
            {
              k: 'progress',
              label: 'Progress',
              render: (a) => (
                <div className="w-24">
                  <div className="text-xs">{a.progress}%</div>
                  <ProgressBar value={a.progress} color={ST[caSt(a.eff)].dot} label={`${a.id} progress`} />
                </div>
              ),
            },
            {
              k: 'eff',
              label: 'Status',
              render: (a) => <StatusBadge st={caSt(a.eff)} label={a.eff} />,
            },
          ]}
        />
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {CA_STATUS.map((s) => {
            const col = rows.filter((a) => a.eff === s);
            return (
              <section key={s} className="w-72 shrink-0 bg-pg border border-line rounded-xl p-2" aria-label={`${s} column`}>
                <h3 className="flex items-center justify-between px-1 py-1 font-cond font-semibold text-navy">
                  <span className="flex items-center gap-1.5">
                    <Icon
                      n={ST[caSt(s)].icon}
                      s={16}
                      style={{
                        color: ST[caSt(s)].dot,
                      }}
                    />
                    {s}
                  </span>
                  <span className="text-xs bg-white border border-line rounded-full px-2">{col.length}</span>
                </h3>
                <div className="space-y-2 mt-1">
                  {col.map((a) => (
                    <div key={a.id} className="bg-white border border-line rounded-lg p-2.5 text-sm">
                      <button type="button" className="text-left w-full" onClick={() => setSel(a.id)}>
                        <div className="flex justify-between gap-2">
                          <b>{a.id}</b>
                          <StatusBadge st={prioSt(a.priority)} label={a.priority} />
                        </div>
                        <div className="mt-1">{a.action}</div>
                        <div className="text-xs text-sub mt-1">
                          {a.assignee}
                          {'; due '}
                          {fmtD(a.due)}
                        </div>
                      </button>
                      <div className="mt-1.5">
                        <ProgressBar value={a.progress} color={ST[caSt(a.eff)].dot} label={`${a.id} progress`} />
                      </div>
                      <label className="sr-only" htmlFor={`mv-${a.id}`}>
                        {'Move '}
                        {a.id}
                      </label>
                      <select
                        id={`mv-${a.id}`}
                        value=""
                        onChange={(e) => e.target.value && move(a, e.target.value)}
                        className="mt-2 w-full rounded border border-line text-xs py-1"
                      >
                        <option value="">Move to…</option>
                        {CA_STATUS.filter((x) => x !== a.eff && x !== 'Overdue').map((x) => (
                          <option key={x} value={x}>
                            {x}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                  {col.length === 0 && <p className="text-xs text-sub px-1 py-3 text-center">No actions</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {cur && <CAPanel a={cur} onClose={() => setSel(null)} />}
    </div>
  );
}
export function CAPanel({ a, onClose }) {
  const { C, update, guard, toast, confirm, log, user, can, rd } = useApp();
  const [v, setV] = useState({
    progress: a.progress,
    status: a.status === 'Overdue' ? 'In Progress' : a.status,
    note: '',
    due: a.due,
    assignee: a.assignee,
    priority: a.priority,
  });
  useEffect(() => {
    setV({
      progress: a.progress,
      status: a.status === 'Overdue' ? 'In Progress' : a.status,
      note: '',
      due: a.due,
      assignee: a.assignee,
      priority: a.priority,
    });
  }, [a.id]);
  const save = async () => {
    if (!guard('Actions', 'e')) return;
    let status = v.status;
    let progress = num(v.progress);
    if (
      status === 'Completed' &&
      !a.evidence.length &&
      !(await confirm({
        title: 'Complete without evidence?',
        message: 'No completion evidence has been uploaded. Mark this action completed anyway?',
        ok: 'Mark completed',
      }))
    )
      return;
    if (status === 'Completed' && !can('Actions', 'a')) {
      status = 'For Review';
      toast('info', 'Your role cannot close actions; the action was sent For Review by the Project Manager.');
    }
    if (status === 'Completed' || status === 'For Review') progress = Math.max(progress, status === 'Completed' ? 100 : progress);
    update((d) => {
      const x = d.actions.find((y) => y.id === a.id);
      const changes = [];
      if (x.progress !== progress) changes.push(`progress ${x.progress}% \u2192 ${progress}%`);
      if (x.status !== status) changes.push(`status ${a.eff} \u2192 ${status}`);
      if (x.due !== v.due) changes.push(`due ${fmtD(x.due)} \u2192 ${fmtD(v.due)}`);
      if (x.assignee !== v.assignee) changes.push(`assigned to ${v.assignee}`);
      Object.assign(x, {
        progress,
        status,
        due: v.due,
        assignee: v.assignee,
        priority: v.priority,
        completed: status === 'Completed' ? x.completed || rd : '',
      });
      x.log.push({
        ts: Date.now(),
        by: user.name,
        text: [changes.join('; '), v.note].filter(Boolean).join('. ') || 'Reviewed with no changes.',
      });
    });
    log('Corrective action updated', 'Corrective Actions', a.id, `${a.eff} ${a.progress}%`, `${status} ${progress}%`);
    toast('success', `${a.id} updated.`);
    setV((o) => ({
      ...o,
      note: '',
    }));
  };
  const addEvidence = (f) => {
    if (!f || !guard('Actions', 'e')) return;
    update((d) => {
      const x = d.actions.find((y) => y.id === a.id);
      x.evidence.push({
        name: f.name,
        size: Math.round(f.size / 1024),
        date: rd,
      });
      x.log.push({
        ts: Date.now(),
        by: user.name,
        text: `Evidence uploaded: ${f.name}`,
      });
    });
    log('Completion evidence uploaded', 'Corrective Actions', a.id, '\u2014', f.name);
    toast('success', `Evidence ${f.name} attached (simulated upload).`);
  };
  const del = async () => {
    if (!guard('Actions', 'd')) return;
    if (
      !(await confirm({
        title: `Delete ${a.id}?`,
        message: 'Delete this corrective action and its history? Consider Cancelled status instead to keep the record.',
        ok: 'Delete action',
        danger: true,
      }))
    )
      return;
    update((d) => {
      d.actions = d.actions.filter((x) => x.id !== a.id);
    });
    log('Corrective action deleted', 'Corrective Actions', a.id, a.action, '\u2014');
    toast('success', `${a.id} deleted.`);
    onClose();
  };
  const ref = refOf(C, a.related);
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`${a.id} corrective action`}
      icon="Wrench"
      footer={
        <>
          {can('Actions', 'd') && (
            <Btn v="danger" icon="Trash2" onClick={del}>
              Delete
            </Btn>
          )}
          <Btn v="primary" icon="Save" onClick={save}>
            Save update
          </Btn>
        </>
      }
    >
      <div className="flex gap-2 flex-wrap mb-3">
        <StatusBadge st={caSt(a.eff)} label={a.eff} size="lg" />
        <StatusBadge st={prioSt(a.priority)} label={`${a.priority} priority`} />
      </div>
      <DL
        items={[
          ['Source module', a.source],
          ['Related record', ref ? <RecLink refObj={ref}>{recordName(C, a.related)}</RecLink> : a.related],
          ['Related alert', a.alert],
          ['Problem', a.problem],
          ['Required action', a.action],
          ['Start date', fmtD(a.start)],
          ['Date completed', fmtD(a.completed)],
          ['Notes', a.notes],
        ]}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 bg-pg rounded-xl p-3">
        <div className="sm:col-span-2">
          <label htmlFor={`pr-${a.id}`} className="block text-sm font-semibold mb-1">
            {'Progress: '}
            {v.progress}%
          </label>
          <input
            id={`pr-${a.id}`}
            type="range"
            min="0"
            max="100"
            step="5"
            value={v.progress}
            onChange={(e) =>
              setV({
                ...v,
                progress: e.target.value,
              })
            }
            className="w-full accent-[#1769AA]"
          />
        </div>
        <Select
          label="Status"
          value={v.status}
          onChange={(x) =>
            setV({
              ...v,
              status: x,
            })
          }
          options={CA_STATUS.filter((s) => s !== 'Overdue')}
        />
        <Select
          label="Priority"
          value={v.priority}
          onChange={(x) =>
            setV({
              ...v,
              priority: x,
            })
          }
          options={PRIORITIES}
        />
        <Select
          label="Assigned person"
          value={v.assignee}
          onChange={(x) =>
            setV({
              ...v,
              assignee: x,
            })
          }
          options={PEOPLE_LIST}
        />
        <Input
          label="Due date"
          type="date"
          value={v.due}
          onChange={(x) =>
            setV({
              ...v,
              due: x,
            })
          }
        />
        <TextArea
          className="sm:col-span-2"
          label="Progress update note"
          value={v.note}
          onChange={(x) =>
            setV({
              ...v,
              note: x,
            })
          }
          rows={2}
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        <div>
          <h3 className="font-cond font-semibold text-navy mb-1 flex items-center gap-1.5">
            <Icon n="Paperclip" s={16} />
            Completion evidence
          </h3>
          {a.evidence.length ? (
            <ul className="text-sm">
              {a.evidence.map((e, i) => (
                <li key={i} className="flex gap-1 items-center">
                  <Icon n="FileText" s={14} />
                  {e.name} <span className="text-xs text-sub">({fmtD(e.date)})</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-sub">No evidence uploaded.</p>
          )}
          <input type="file" id={`ev-${a.id}`} className="sr-only" onChange={(e) => addEvidence(e.target.files[0])} />
          <label
            htmlFor={`ev-${a.id}`}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-semibold cursor-pointer hover:bg-pg"
          >
            <Icon n="Camera" s={16} />
            Upload evidence <NotYet note="Uploads are simulated: the file itself is not stored." />
          </label>
        </div>
        <div>
          <h3 className="font-cond font-semibold text-navy mb-1 flex items-center gap-1.5">
            <Icon n="History" s={16} />
            Activity history
          </h3>
          <ul className="text-sm space-y-1.5 max-h-48 overflow-y-auto">
            {[...a.log].reverse().map((l, i) => (
              <li key={i} className="border-l-2 border-brand pl-2">
                <div>{l.text}</div>
                <div className="text-xs text-sub">
                  {l.by}
                  {', '}
                  {fmtDT(l.ts)}
                </div>
              </li>
            ))}
            {a.log.length === 0 && <li className="text-sub">No updates yet.</li>}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
