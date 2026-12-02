/* PMS — Project Monitoring System. Projects list, profile, create/edit/archive. */
import { useEffect, useMemo, useState } from 'react';
import {
  DEMO_LABEL,
  DISCLAIMER,
  PEOPLE,
  PEOPLE_LIST,
  addDays,
  fmtD,
  nextId,
  num,
  pct,
  peso,
  pesoM,
  validDate,
} from '../lib/core';
import { computeAll } from '../lib/engine';
import { Btn, Check, Chip, DL, FormModal, Icon, Modal, Notice, PageHead, SitePhoto, StatusBadge, useApp } from '../components/ui';

export const PROJECT_FIELDS = [
  {
    type: 'section',
    label: 'Identification',
  },
  {
    k: 'name',
    label: 'Project name',
    req: true,
    full: true,
  },
  {
    k: 'code',
    label: 'Project code',
    req: true,
  },
  {
    k: 'type',
    label: 'Project type',
    type: 'select',
    req: true,
    options: ['Structural retrofitting', 'New construction', 'Repair and maintenance', 'Renovation', 'Civil works', 'Other'],
  },
  {
    k: 'client',
    label: 'Client',
    req: true,
  },
  {
    k: 'contractor',
    label: 'Contractor',
    req: true,
  },
  {
    k: 'location',
    label: 'Project location (general area only)',
    req: true,
    full: true,
  },
  {
    type: 'section',
    label: 'Team',
  },
  {
    k: 'pm',
    label: 'Project Manager',
    type: 'select',
    req: true,
    options: PEOPLE_LIST,
  },
  {
    k: 'pe',
    label: 'Project Engineer',
    type: 'select',
    req: true,
    options: PEOPLE_LIST,
  },
  {
    k: 'team',
    label: 'Team members (one per line, name and role)',
    type: 'textarea',
    rows: 3,
  },
  {
    type: 'section',
    label: 'Contract, budget and dates',
  },
  {
    k: 'contract',
    label: 'Contract amount',
    type: 'peso',
    req: true,
    min: 1,
  },
  {
    k: 'budget',
    label: 'Approved budget',
    type: 'peso',
    req: true,
    min: 1,
  },
  {
    k: 'start',
    label: 'Planned start date',
    type: 'date',
    req: true,
  },
  {
    k: 'finish',
    label: 'Planned completion date',
    type: 'date',
    req: true,
  },
  {
    k: 'reportDate',
    label: 'Reporting date',
    type: 'date',
    req: true,
  },
  {
    k: 'currency',
    label: 'Currency',
    type: 'select',
    req: true,
    options: ['PHP'],
    placeholder: void 0,
  },
  {
    k: 'phase',
    label: 'Current project phase',
    type: 'select',
    req: true,
    options: [
      'Pre-construction',
      'Mobilization',
      'Structural strengthening',
      'Superstructure',
      'MEP and finishing',
      'Close-out',
      'Completed',
    ],
  },
  {
    k: 'status',
    label: 'Project status',
    type: 'select',
    req: true,
    options: ['Active', 'On Hold', 'Completed', 'Archived'],
  },
  {
    k: 'desc',
    label: 'Description',
    type: 'textarea',
    req: true,
  },
  {
    k: 'ack',
    label:
      'I confirm that this project uses anonymized or authorized data and contains no confidential personal, supplier, contractual or financial information.',
    type: 'checkbox',
    req: true,
  },
];
export function ProjectsPage() {
  const { db, update, guard, toast, confirm, log, user, setSession, session, nav, can, intent, clearIntent } = useApp();
  const [form, setForm] = useState(null);
  const [profile, setProfile] = useState(null);
  const [showArch, setShowArch] = useState(false);
  useEffect(() => {
    if (!intent) return;
    if (intent.action === 'create') startCreate();
    clearIntent();
  }, [intent]);
  const stats = useMemo(
    () => Object.fromEntries(db.projects.map((p) => [p.id, computeAll(db, p.id, session.rd)])),
    [db, session.rd],
  );
  function startCreate() {
    if (!guard('Projects', 'c')) return;
    setForm({
      mode: 'add',
      init: {
        name: '',
        code: `PMS-DEMO-${String(db.projects.length + 1).padStart(2, '0')}`,
        type: 'Repair and maintenance',
        client: '',
        contractor: db.settings.company,
        location: '',
        pm: PEOPLE.pm,
        pe: PEOPLE.pe,
        team: '',
        contract: '',
        budget: '',
        start: session.rd,
        finish: addDays(session.rd, 180),
        reportDate: session.rd,
        currency: 'PHP',
        phase: 'Pre-construction',
        status: 'Active',
        desc: '',
        ack: false,
      },
    });
  }
  const save = (v) => {
    const isNew = form.mode === 'add';
    const id = isNew ? nextId(db.projects, 'P-') : form.id;
    const data = {
      name: v.name,
      code: v.code,
      type: v.type,
      client: v.client,
      contractor: v.contractor,
      location: v.location,
      pm: v.pm,
      pe: v.pe,
      team: String(v.team || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      contract: num(v.contract),
      budget: num(v.budget),
      start: v.start,
      finish: v.finish,
      currency: 'PHP',
      phase: v.phase,
      status: v.status,
      desc: v.desc,
      ack: !!v.ack,
    };
    update((d) => {
      if (isNew) {
        d.projects.push({
          id,
          demo: false,
          baseline: null,
          calendar: { workDays: [1, 2, 3, 4, 5, 6], holidays: [] },
          nearCriticalThresholdWd: 5,
          largeLagWd: 10,
          targetFinish: null,
          levels: [],
          generationInstances: [],
          ...data,
        });
        d.costs.push({
          id: nextId(d.costs, 'C-', 3),
          pid: id,
          code: 'CON-01',
          category: 'Contingency',
          desc: 'Project contingency reserve',
          vendor: '\u2014',
          act: '',
          orig: Math.round(num(v.budget) * 0.05),
          chg: 0,
          baseCommitted: 0,
          actual: 0,
          etc: 0,
          ref: '',
          date: v.reportDate,
          payment: 'Not applicable',
          notes: 'Created automatically at 5% of the approved budget. Add further budget items in Cost.',
          history: [],
          attachments: [],
        });
      } else
        Object.assign(
          d.projects.find((p) => p.id === id),
          data,
        );
    });
    log(isNew ? 'Project created' : 'Project updated', 'Projects', v.code, '\u2014', v.name);
    if (isNew) {
      setSession({
        pid: id,
        rd: v.reportDate,
      });
      toast('success', `${v.name} created and selected. Next: build the schedule baseline.`);
    } else toast('success', 'Project profile saved.');
    setForm(null);
  };
  const archive = async (p) => {
    if (!guard('Projects', 'e')) return;
    const to = p.status === 'Archived' ? 'Active' : 'Archived';
    if (
      !(await confirm({
        title: `${to === 'Archived' ? 'Archive' : 'Restore'} project?`,
        message:
          to === 'Archived'
            ? `Archive ${p.name}? It will be hidden from the project selector but kept for reporting.`
            : `Restore ${p.name} to active projects?`,
        ok: to === 'Archived' ? 'Archive project' : 'Restore project',
        danger: to === 'Archived',
      }))
    )
      return;
    update((d) => {
      d.projects.find((x) => x.id === p.id).status = to;
    });
    if (to === 'Archived' && session.pid === p.id) {
      const other = db.projects.find((x) => x.id !== p.id && x.status !== 'Archived');
      if (other)
        setSession({
          pid: other.id,
        });
    }
    log(to === 'Archived' ? 'Project archived' : 'Project restored', 'Projects', p.code, p.status, to);
    toast('success', `${p.name} ${to === 'Archived' ? 'archived' : 'restored'}.`);
  };
  const list = db.projects.filter((p) => showArch || p.status !== 'Archived');
  const pp = db.projects.find((p) => p.id === profile);
  return (
    <div>
      <PageHead
        icon="Building2"
        title="Projects"
        desc="Create, select and maintain project profiles. The Six-Storey Norbert Building Retrofitting Project is the anonymized demonstration case."
        actions={
          <>
            <Check label="Show archived projects" checked={showArch} onChange={setShowArch} />
            <Btn v="primary" icon="Plus" onClick={startCreate}>
              Create project
            </Btn>
          </>
        }
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.map((p) => {
          const s = stats[p.id];
          const sel = p.id === session.pid;
          return (
            <article
              key={p.id}
              className={`bg-white border rounded-xl overflow-hidden ${sel ? 'border-brand ring-2 ring-sky2' : 'border-line'}`}
            >
              <div className="h-24 bg-sky2 relative overflow-hidden">
                <div className="absolute inset-0 opacity-90">
                  <SitePhoto seed={db.projects.indexOf(p)} />
                </div>
                {p.demo && (
                  <span className="absolute top-2 left-2">
                    <Chip tone="navy">
                      <Icon n="ShieldCheck" s={12} />
                      {p.id === 'P-001' ? 'Anonymized Academic Demonstration Case' : 'Fictional sample project'}
                    </Chip>
                  </span>
                )}
              </div>
              <div className="p-4">
                <div className="text-xs text-sub">
                  {p.code}
                  {'; '}
                  {p.type}
                </div>
                <h2 className="font-cond text-lg font-bold text-navy leading-tight mt-0.5">{p.name}</h2>
                <div className="flex flex-wrap gap-2 mt-2">
                  {s && <StatusBadge st={s.overallSt} label={s.overallLabel} title={s.overallText} />}
                  <Chip>{p.status}</Chip>
                  <Chip tone="blue">{p.phase}</Chip>
                </div>
                {s && (
                  <div className="grid grid-cols-2 gap-2 mt-3 text-sm">
                    <div>
                      <div className="text-xs text-sub">Actual / planned</div>
                      <b>
                        {pct(s.actualProg, 1)}
                        {' / '}
                        {pct(s.plannedProg, 1)}
                      </b>
                    </div>
                    <div>
                      <div className="text-xs text-sub">Forecast / budget</div>
                      <b>
                        {pesoM(s.T.forecast)}
                        {' / '}
                        {pesoM(s.T.revised)}
                      </b>
                    </div>
                    <div>
                      <div className="text-xs text-sub">Schedule</div>
                      <b>
                        {fmtD(p.start)}
                        {' to '}
                        {fmtD(p.finish)}
                      </b>
                    </div>
                    <div>
                      <div className="text-xs text-sub">Open alerts</div>
                      <b>
                        {s.notifs.filter((n) => n.sev === 'critical').length}
                        {' critical'}
                      </b>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-2 mt-4">
                  <Btn
                    size="sm"
                    v={sel ? 'navy' : 'primary'}
                    icon={sel ? 'CircleCheck' : 'Eye'}
                    onClick={() => {
                      setSession({
                        pid: p.id,
                      });
                      toast('success', `${p.name} selected.`);
                      nav('dashboard');
                    }}
                  >
                    {sel ? 'Selected: open dashboard' : 'Select project'}
                  </Btn>
                  <Btn size="sm" icon="FileText" onClick={() => setProfile(p.id)}>
                    Profile
                  </Btn>
                  <Btn
                    size="sm"
                    icon="Pencil"
                    onClick={() => {
                      if (guard('Projects', 'e'))
                        setForm({
                          mode: 'edit',
                          id: p.id,
                          init: {
                            ...p,
                            team: (p.team || []).join('\n'),
                            reportDate: session.rd,
                          },
                        });
                    }}
                  >
                    Edit
                  </Btn>
                  {can('Projects', 'e') && (
                    <Btn size="sm" v="ghost" icon="FolderOpen" onClick={() => archive(p)}>
                      {p.status === 'Archived' ? 'Restore' : 'Archive'}
                    </Btn>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <Modal
        open={!!pp}
        onClose={() => setProfile(null)}
        size="lg"
        title={pp ? pp.name : ''}
        icon="Building2"
        subtitle={pp ? `${pp.code}; ${pp.demo ? DEMO_LABEL : 'User-created project'}` : ''}
      >
        {pp && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <SitePhoto seed={db.projects.indexOf(pp)} caption="Project photograph placeholder" />
              </div>
              <div className="md:col-span-2">
                <DL
                  items={[
                    ['Client', pp.client],
                    ['Contractor', pp.contractor],
                    ['Project Manager', pp.pm],
                    ['Project Engineer', pp.pe],
                    ['Project type', pp.type],
                    ['Location', pp.location],
                    ['Contract amount', peso(pp.contract)],
                    ['Approved budget', peso(pp.budget)],
                    ['Planned start', fmtD(pp.start)],
                    ['Planned completion', fmtD(pp.finish)],
                    ['Current phase', pp.phase],
                    ['Status', pp.status],
                    ['Currency', 'Philippine peso (\u20B1)'],
                    ['Baseline', pp.baseline ? `Approved ${fmtD(pp.baseline.date)} by ${pp.baseline.by}` : 'Not yet approved'],
                  ]}
                />
              </div>
            </div>
            <p className="text-sm mt-3">{pp.desc}</p>
            <div className="mt-3">
              <div className="font-semibold text-navy text-sm">Team members</div>
              <ul className="text-sm list-disc pl-5">
                {(pp.team || []).map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
                {!(pp.team || []).length && <li className="text-sub">None listed</li>}
              </ul>
            </div>
            <ProjectChecklist db={db} p={pp} />
            {pp.demo && (
              <Notice tone="orange" icon="ShieldCheck" className="mt-3">
                {DISCLAIMER}
              </Notice>
            )}
          </>
        )}
      </Modal>
      <FormModal
        open={!!form}
        onClose={() => setForm(null)}
        size="lg"
        title={form ? (form.mode === 'add' ? 'Create project' : `Edit ${form.init.code}`) : ''}
        icon="Building2"
        fields={PROJECT_FIELDS}
        initial={form ? form.init : {}}
        onSubmit={save}
        submitLabel={form && form.mode === 'add' ? 'Create project' : 'Save profile'}
        intro={
          <Notice tone="orange" icon="ShieldCheck">
            Enter only anonymized or authorized information. Use general locations and role titles instead of personal details
            where possible.
          </Notice>
        }
        validate={(v) => {
          const e = {};
          if (validDate(v.start) && validDate(v.finish) && v.finish <= v.start)
            e.finish = 'Planned completion must be after the planned start.';
          if (num(v.budget) > num(v.contract) && v.contract)
            e.budget = 'Approved budget normally does not exceed the contract amount. Check the values.';
          if (form && form.mode === 'add' && db.projects.some((p) => p.code === v.code))
            e.code = 'This project code is already used.';
          return e;
        }}
      />
    </div>
  );
}
export function ProjectChecklist({ db, p }) {
  const items = [
    ['Project information entered', !!p.name && !!p.contract],
    ['Schedule created or imported', db.activities.some((a) => a.pid === p.id)],
    ['Schedule baseline approved', !!p.baseline],
    ['Budget and cost codes created', db.costs.filter((c) => c.pid === p.id).length > 1],
    ['Procurement plan linked to activities', db.procurements.some((x) => x.pid === p.id && x.act)],
    ['Progress, cost and procurement updates recorded', db.activities.some((a) => a.pid === p.id && a.actual > 0)],
    ['Corrective actions assigned', db.actions.some((a) => a.pid === p.id)],
    ['Project completed and archived', p.status === 'Archived' || p.status === 'Completed'],
  ];
  return (
    <div className="mt-4">
      <div className="font-semibold text-navy text-sm mb-1">Monitoring set-up checklist</div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-sm">
        {items.map(([l, ok]) => (
          <li key={l} className="flex items-center gap-1.5">
            <Icon n={ok ? 'CircleCheck' : 'CircleDashed'} s={16} className={ok ? 'text-green-600' : 'text-slate-400'} />
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}
