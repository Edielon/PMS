/* PMS — Project Monitoring System. Risks and issues register with probability-impact matrix. */
import { useEffect, useState } from 'react';
import { PEOPLE, PEOPLE_LIST, PRIORITIES, RISK_STATUS, STRATEGIES, addDays, fmtD, nextId, num } from '../lib/core';
import {
  Btn,
  Card,
  Chip,
  DL,
  FilterSelect,
  FormModal,
  KPI,
  Modal,
  Notice,
  PageHead,
  SearchBox,
  StatusBadge,
  Table,
  Toolbar,
  prioSt,
  useApp,
} from '../components/ui';
import { RecLink, recordName } from './Dashboard';

export const scorePriority = (p, i) => {
  const s = num(p) * num(i);
  return s >= 16 ? 'Critical' : s >= 10 ? 'High' : s >= 5 ? 'Medium' : 'Low';
};
export function riskFields(C) {
  return [
    {
      k: 'type',
      label: 'Type',
      type: 'select',
      req: true,
      options: ['Risk', 'Issue'],
      placeholder: void 0,
    },
    {
      k: 'source',
      label: 'Source module',
      type: 'select',
      req: true,
      options: ['Schedule', 'Cost', 'Procurement', 'Site', 'Other'],
    },
    {
      k: 'title',
      label: 'Title',
      req: true,
      full: true,
    },
    {
      k: 'desc',
      label: 'Description',
      type: 'textarea',
      req: true,
    },
    {
      k: 'act',
      label: 'Related activity',
      type: 'select',
      placeholder: 'None',
      options: C.acts.map((a) => ({
        v: a.id,
        l: `${a.id} ${a.name}`,
      })),
    },
    {
      k: 'proc',
      label: 'Related procurement item',
      type: 'select',
      placeholder: 'None',
      options: C.procs.map((p) => ({
        v: p.id,
        l: `${p.id} ${p.item}`,
      })),
    },
    {
      k: 'cost',
      label: 'Related cost item',
      type: 'select',
      placeholder: 'None',
      options: C.costs.map((c) => ({
        v: c.id,
        l: `${c.code} ${c.desc}`,
      })),
    },
    {
      k: 'owner',
      label: 'Owner',
      type: 'select',
      req: true,
      options: PEOPLE_LIST,
    },
    {
      k: 'prob',
      label: 'Probability (1 rare to 5 almost certain)',
      type: 'select',
      req: true,
      options: ['1', '2', '3', '4', '5'],
    },
    {
      k: 'impact',
      label: 'Impact (1 minor to 5 severe)',
      type: 'select',
      req: true,
      options: ['1', '2', '3', '4', '5'],
    },
    {
      k: 'priority',
      label: 'Priority',
      type: 'select',
      req: true,
      options: PRIORITIES,
      hint: 'Suggested from probability \xD7 impact; you may override it.',
    },
    {
      k: 'strategy',
      label: 'Response strategy',
      type: 'select',
      req: true,
      options: STRATEGIES,
    },
    {
      k: 'action',
      label: 'Required action',
      type: 'textarea',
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
      options: RISK_STATUS,
    },
    {
      k: 'identified',
      label: 'Date identified',
      type: 'date',
      req: true,
    },
  ];
}
export function RisksPage() {
  const { C, db, update, guard, toast, confirm, log, user, intent, clearIntent, openCA, can, rd } = useApp();
  const [sel, setSel] = useState(null);
  const [form, setForm] = useState(null);
  const [q, setQ] = useState('');
  const [fType, setFType] = useState('');
  const [fSt, setFSt] = useState('');
  const [fPr, setFPr] = useState('');
  const [cell, setCell] = useState(null);
  useEffect(() => {
    if (!intent) return;
    if (intent.open) setSel(intent.open);
    if (intent.action === 'add') startAdd();
    clearIntent();
  }, [intent]);
  if (!C) return null;
  function startAdd() {
    if (!guard('Risks', 'c')) return;
    setForm({
      mode: 'add',
      init: {
        type: 'Issue',
        source: 'Schedule',
        title: '',
        desc: '',
        act: '',
        proc: '',
        cost: '',
        owner: PEOPLE.pm,
        prob: '3',
        impact: '3',
        priority: 'Medium',
        strategy: 'Mitigate',
        action: '',
        due: addDays(rd, 7),
        status: 'Open',
        identified: rd,
      },
    });
  }
  const save = (v) => {
    const isNew = form.mode === 'add';
    const id = isNew ? nextId(db.risks, 'RI-') : form.id;
    const data = {
      ...v,
      prob: num(v.prob),
      impact: num(v.impact),
      closed: ['Resolved', 'Closed'].includes(v.status) ? v.closed || rd : '',
    };
    update((d) => {
      if (isNew)
        d.risks.push({
          id,
          pid: C.P.id,
          ...data,
        });
      else
        Object.assign(
          d.risks.find((r2) => r2.id === id),
          data,
        );
    });
    log(
      isNew ? `${v.type} reported` : `${v.type} updated`,
      'Risks and Issues',
      id,
      isNew ? '\u2014' : C.risks.find((r2) => r2.id === id).priority,
      `${v.priority}; ${v.status}`,
    );
    toast('success', `${isNew ? 'Recorded' : 'Saved'} ${id}.`);
    setForm(null);
  };
  const resolve = async (r2) => {
    if (!guard('Risks', 'e')) return;
    if (
      !(await confirm({
        title: `Mark ${r2.id} resolved?`,
        message: `Confirm that "${r2.title}" has been resolved. The closing date will be ${fmtD(rd)}.`,
        ok: 'Mark resolved',
      }))
    )
      return;
    update((d) => {
      const x = d.risks.find((y) => y.id === r2.id);
      x.status = 'Resolved';
      x.closed = rd;
    });
    log('Risk or issue resolved', 'Risks and Issues', r2.id, r2.status, 'Resolved');
    toast('success', `${r2.id} marked resolved.`);
    setSel(null);
  };
  const active = C.risks.filter((r2) => !['Resolved', 'Closed'].includes(r2.status));
  const rows = C.risks.filter(
    (r2) =>
      (!fType || r2.type === fType) &&
      (!fSt || r2.status === fSt) &&
      (!fPr || r2.priority === fPr) &&
      (!cell || (r2.prob === cell[0] && r2.impact === cell[1] && !['Resolved', 'Closed'].includes(r2.status))) &&
      (!q || `${r2.id} ${r2.title} ${r2.desc} ${r2.owner} ${r2.act} ${r2.proc}`.toLowerCase().includes(q.toLowerCase())),
  );
  const r = C.risks.find((x) => x.id === sel);
  const heat = (p, i) => {
    const s = p * i;
    return s >= 16 ? '#FCA5A5' : s >= 10 ? '#FCD34D' : s >= 5 ? '#BFDBFE' : '#E2E8F0';
  };
  return (
    <div>
      <PageHead
        icon="Flag"
        title="Risks and issues"
        desc="Register of potential risks and current issues, linked to activities, procurement items and cost items."
        actions={
          <Btn v="primary" icon="Plus" onClick={startAdd}>
            Add risk or issue
          </Btn>
        }
      />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        <Card title="Probability and impact matrix" icon="Activity" desc="Open records. Select a cell to filter." bodyClass="p-3">
          <div className="flex gap-2">
            <div
              className="flex flex-col justify-between text-[10px] text-sub py-1"
              style={{
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)',
              }}
            >
              Probability
            </div>
            <div className="flex-1">
              <div className="grid grid-cols-5 gap-1">
                {[5, 4, 3, 2, 1].map((p) =>
                  [1, 2, 3, 4, 5].map((i) => {
                    const n = active.filter((x) => x.prob === p && x.impact === i).length;
                    const on = cell && cell[0] === p && cell[1] === i;
                    return (
                      <button
                        type="button"
                        key={`${p}${i}`}
                        onClick={() => setCell(on ? null : [p, i])}
                        aria-label={`Probability ${p}, impact ${i}: ${n} records`}
                        className={`h-10 rounded text-sm font-bold ${on ? 'ring-2 ring-navy' : ''}`}
                        style={{
                          background: heat(p, i),
                          color: '#1F2937',
                        }}
                      >
                        {n || ''}
                      </button>
                    );
                  }),
                )}
              </div>
              <div className="text-[10px] text-sub text-center mt-1">Impact (1 to 5)</div>
            </div>
          </div>
        </Card>
        <div className="lg:col-span-2 grid grid-cols-2 md:grid-cols-4 gap-3 content-start">
          <KPI icon="Flag" label="Open issues" value={active.filter((x) => x.type === 'Issue').length} tone="orange" />
          <KPI icon="TriangleAlert" label="Open risks" value={active.filter((x) => x.type === 'Risk').length} />
          <KPI
            icon="CircleX"
            label="Critical priority"
            value={active.filter((x) => x.priority === 'Critical').length}
            s={{
              st: 'red',
              label: 'Critical',
            }}
          />
          <KPI icon="CircleCheck" label="Resolved or closed" value={C.risks.length - active.length} />
        </div>
      </div>
      <Toolbar>
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Search title, owner, record"
          label="Search risks and issues"
          className="w-full sm:w-72"
        />
        <FilterSelect label="Type" value={fType} onChange={setFType} options={['Risk', 'Issue']} />
        <FilterSelect label="Priority" value={fPr} onChange={setFPr} options={PRIORITIES} />
        <FilterSelect label="Status" value={fSt} onChange={setFSt} options={RISK_STATUS} />
        {cell && (
          <Btn size="sm" icon="X" onClick={() => setCell(null)}>
            Clear matrix filter
          </Btn>
        )}
      </Toolbar>
      <Table
        caption="Risk and issue register"
        rows={rows}
        onRow={(x) => setSel(x.id)}
        cols={[
          {
            k: 'id',
            label: 'ID',
          },
          {
            k: 'type',
            label: 'Type',
            render: (x) => <Chip tone={x.type === 'Issue' ? 'orange' : 'blue'}>{x.type}</Chip>,
          },
          {
            k: 'title',
            label: 'Title',
            tdCls: 'min-w-[240px]',
          },
          {
            k: 'source',
            label: 'Source',
          },
          {
            k: 'score',
            label: 'P \xD7 I',
            render: (x) => `${x.prob} \xD7 ${x.impact} = ${x.prob * x.impact}`,
            sort: (x) => x.prob * x.impact,
          },
          {
            k: 'priority',
            label: 'Priority',
            render: (x) => <StatusBadge st={prioSt(x.priority)} label={x.priority} />,
            sort: (x) => PRIORITIES.indexOf(x.priority),
          },
          {
            k: 'owner',
            label: 'Owner',
          },
          {
            k: 'due',
            label: 'Due',
            render: (x) => (
              <span className={x.due < rd && !['Resolved', 'Closed'].includes(x.status) ? 'text-red-700 font-semibold' : ''}>
                {fmtD(x.due)}
              </span>
            ),
          },
          {
            k: 'status',
            label: 'Status',
          },
        ]}
      />
      <Modal
        open={!!r}
        onClose={() => setSel(null)}
        size="lg"
        title={r ? `${r.id} ${r.title}` : ''}
        icon="Flag"
        footer={
          r && (
            <>
              {!['Resolved', 'Closed'].includes(r.status) && (
                <Btn icon="CircleCheck" onClick={() => resolve(r)}>
                  Mark resolved
                </Btn>
              )}
              <Btn
                icon="Pencil"
                onClick={() => {
                  if (guard('Risks', 'e'))
                    setForm({
                      mode: 'edit',
                      id: r.id,
                      init: {
                        ...r,
                        prob: String(r.prob),
                        impact: String(r.impact),
                      },
                    });
                }}
              >
                Edit
              </Btn>
              <Btn
                v="orange"
                icon="Wrench"
                onClick={() =>
                  openCA({
                    source: 'Risks and Issues',
                    related: r.id,
                    alert: r.title,
                    problem: r.desc,
                    action: r.action,
                    priority: r.priority,
                    assignee: r.owner,
                  })
                }
              >
                Create corrective action
              </Btn>
            </>
          )
        }
      >
        {r && (
          <>
            <div className="flex gap-2 mb-3 flex-wrap">
              <Chip tone={r.type === 'Issue' ? 'orange' : 'blue'}>{r.type}</Chip>
              <StatusBadge st={prioSt(r.priority)} label={`${r.priority} priority`} />
              <Chip>{r.status}</Chip>
            </div>
            <DL
              items={[
                ['Description', r.desc],
                ['Source module', r.source],
                [
                  'Related activity',
                  r.act ? (
                    <RecLink
                      refObj={{
                        type: 'act',
                        id: r.act,
                      }}
                    >
                      {recordName(C, r.act)}
                    </RecLink>
                  ) : (
                    'None'
                  ),
                ],
                [
                  'Related procurement item',
                  r.proc ? (
                    <RecLink
                      refObj={{
                        type: 'proc',
                        id: r.proc,
                      }}
                    >
                      {recordName(C, r.proc)}
                    </RecLink>
                  ) : (
                    'None'
                  ),
                ],
                [
                  'Related cost item',
                  r.cost ? (
                    <RecLink
                      refObj={{
                        type: 'cost',
                        id: r.cost,
                      }}
                    >
                      {recordName(C, r.cost)}
                    </RecLink>
                  ) : (
                    'None'
                  ),
                ],
                ['Probability', `${r.prob} of 5`],
                ['Impact', `${r.impact} of 5`],
                ['Owner', r.owner],
                ['Response strategy', r.strategy],
                ['Required action', r.action],
                ['Due date', fmtD(r.due)],
                ['Date identified', fmtD(r.identified)],
                ['Date closed', fmtD(r.closed)],
                [
                  'Corrective actions',
                  C.actions
                    .filter((a) => a.related === r.id)
                    .map((a) => a.id)
                    .join(', ') || 'None',
                ],
              ]}
            />
          </>
        )}
      </Modal>
      <FormModal
        open={!!form}
        onClose={() => setForm(null)}
        size="lg"
        title={form ? (form.mode === 'add' ? 'Add risk or issue' : `Edit ${form.id}`) : ''}
        icon="Flag"
        fields={riskFields(C)}
        initial={form ? form.init : {}}
        onSubmit={save}
        submitLabel={form && form.mode === 'add' ? 'Add to register' : 'Save changes'}
        intro={
          form && (
            <Notice icon="Info">
              Priority guide from probability × impact: 16 or more Critical, 10 to 15 High, 5 to 9 Medium, below 5 Low.
            </Notice>
          )
        }
      />
    </div>
  );
}
