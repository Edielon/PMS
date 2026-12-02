/* PMS — Project Monitoring System. Schedule module: table, Gantt, milestones, calendar, charts, look-ahead, delayed view, import. */
import { NotYet, NotYetButton } from '../components/NotYet';
import { useEffect, useRef, useState } from 'react';
import * as RC from 'recharts';
import {
  D,
  MON,
  MONTHS,
  PEOPLE,
  PEOPLE_LIST,
  RANK,
  ST,
  addDays,
  diff,
  fmtD,
  iso,
  nextId,
  num,
  pad,
  pct,
  peso,
  pl,
  pts,
  validDate,
} from '../lib/core';
import { sCurve, schedStatus } from '../lib/engine';
import {
  Btn,
  CHART_COLORS,
  Card,
  ChartBox,
  Chip,
  DL,
  Empty,
  FilterSelect,
  FormModal,
  Icon,
  IconBtn,
  Input,
  Modal,
  Notice,
  PageHead,
  ProgressBar,
  SearchBox,
  Select,
  StatusBadge,
  Table,
  Tabs,
  TextArea,
  Toolbar,
  tickStyle,
  tipStyle,
  useApp,
} from '../components/ui';
import { RecLink } from './Dashboard';
import { syncPlannedDates, approveBaseline as approveBaselineDb, predText } from '../lib/cpm/sync';
import { convertLegacyActivities } from '../lib/cpm/migrate';
import { ScheduleSettings } from './schedule/ScheduleSettings';
import { Validation } from './schedule/Validation';
import { FragnetLibrary } from './schedule/FragnetLibrary';
import { GeneratorWizard, GenerationReport } from './schedule/GeneratorWizard';
import { PredecessorEditor, predecessorError } from './schedule/PredecessorEditor';
import { CheckBadge, ColumnPicker, CritTag, FinishLine, FloatValue, cpmCols, useCpmColumns } from './schedule/CpmColumns';

export const DEP_TYPES = [
  {
    v: 'FS',
    l: 'Finish-to-start (FS)',
  },
  {
    v: 'SS',
    l: 'Start-to-start (SS)',
  },
  {
    v: 'FF',
    l: 'Finish-to-finish (FF)',
  },
  {
    v: 'SF',
    l: 'Start-to-finish (SF)',
  },
];
export function activityFields(C, editingId) {
  return [
    {
      k: 'wbs',
      label: 'WBS code',
      req: true,
      placeholder: 'e.g. 3.12',
    },
    {
      k: 'name',
      label: 'Activity name',
      req: true,
    },
    {
      k: 'desc',
      label: 'Description',
      type: 'textarea',
    },
    {
      k: 'parent',
      label: 'Parent activity / WBS group',
      placeholder: 'e.g. Structural strengthening',
    },
    {
      k: 'assignee',
      label: 'Assigned person',
      type: 'select',
      req: true,
      options: PEOPLE_LIST,
    },
    {
      k: 'durationWd',
      label: 'Duration (working days)',
      type: 'number',
      req: true,
      min: 0,
      step: 1,
      hint: 'Whole working days on the project calendar. Use 0 for a milestone.',
    },
    {
      k: 'predecessors',
      label: 'Predecessors',
      type: 'custom',
      full: true,
      render: (val, set, err) => (
        <PredecessorEditor
          value={val}
          onChange={set}
          err={err}
          options={C.acts.filter((a) => a.id !== editingId).map((a) => ({ v: a.id, l: `${a.id} ${a.name}` }))}
        />
      ),
    },
    {
      k: 'ms',
      label: 'This activity is a milestone',
      type: 'checkbox',
    },
  ];
}
export const cleanPreds = (rows = []) =>
  rows.map((r) => ({ activityId: r.activityId, type: r.type === 'SS' ? 'SS' : 'FS', lagWd: Number(r.lagWd) || 0 }));
export const validateActivity = (v) => {
  const e = {};
  const d = Number(v.durationWd);
  if (v.durationWd !== '' && v.durationWd != null && (!Number.isInteger(d) || d < 0))
    e.durationWd = 'Enter the duration as a whole number of working days, 0 or more.';
  else if (v.ms && d !== 0) e.durationWd = 'A milestone has zero duration. Set the duration to 0.';
  else if (!v.ms && d === 0) e.durationWd = 'A duration of 0 makes this a milestone. Tick the milestone box or enter at least 1 day.';
  const pe = predecessorError(v.predecessors, v.id);
  if (pe) e.predecessors = pe;
  return e;
};
export function SchedulePage() {
  const { C, db, update, guard, toast, confirm, log, user, intent, clearIntent, openRec, can, rd, nav } = useApp();
  const [tab, setTab] = useState('table');
  const [q, setQ] = useState('');
  const [fSt, setFSt] = useState('');
  const [fWho, setFWho] = useState('');
  const [fGroup, setFGroup] = useState('');
  const [fCrit, setFCrit] = useState('');
  const [sel, setSel] = useState(null);
  const [form, setForm] = useState(null);
  const [progress, setProgress] = useState(null);
  const [cpmShown, toggleCpm] = useCpmColumns();
  const [settings, setSettings] = useState(false);
  const [wizard, setWizard] = useState(false);
  const [genReport, setGenReport] = useState(null);
  useEffect(() => {
    if (!C || !C.cpm || C.cpmStale || !C.cpm.ok) return;
    const P0 = C.P;
    if (P0.lastValidCpm && P0.lastValidCpm.finish === C.cpm.finish && JSON.stringify(P0.lastValidCpm.results) === JSON.stringify(C.cpm.results)) return;
    update((d) => {
      const p = d.projects.find((x) => x.id === P0.id);
      if (p) p.lastValidCpm = C.cpm;
    });
  }, [C && C.cpm]);
  useEffect(() => {
    if (!intent) return;
    if (intent.open) setSel(intent.open);
    if (intent.tab) setTab(intent.tab);
    if (intent.genReport) setGenReport(intent.genReport);
    if (intent.action === 'add') startAdd(false);
    if (intent.action === 'progress')
      setProgress({
        id: '',
      });
    clearIntent();
  }, [intent]);
  if (!C) return null;
  const P = C.P;
  const startAdd = (ms) => {
    if (!guard('Schedule', 'c')) return;
    setForm({
      mode: 'add',
      init: {
        wbs: '',
        name: '',
        desc: '',
        parent: '',
        assignee: user.name && PEOPLE_LIST.includes(user.name) ? user.name : PEOPLE.pe,
        durationWd: ms ? 0 : 5,
        predecessors: [],
        ms: !!ms,
      },
    });
  };
  const saveActivity = (v) => {
    const isNew = form.mode === 'add';
    const id = isNew ? nextId(db.activities, v.ms ? 'M-' : 'A-') : form.id;
    update((d) => {
      if (isNew)
        d.activities.push({
          id,
          pid: P.id,
          wbs: v.wbs,
          name: v.name,
          desc: v.desc || '',
          parent: v.parent || '',
          assignee: v.assignee,
          ps: P.start || rd,
          pf: P.start || rd,
          as: '',
          af: '',
          actual: 0,
          durationWd: Number(v.durationWd),
          predecessors: cleanPreds(v.predecessors),
          pred: (v.predecessors[0] || {}).activityId || '',
          dep: (v.predecessors[0] || {}).type || 'FS',
          percentComplete: 0,
          actualStart: null,
          actualFinish: null,
          ms: !!v.ms,
          reason: '',
          ca: '',
          by: user.name,
          at: rd,
        });
      else {
        const a = d.activities.find((x) => x.id === id);
        if (a.generated) a.userEdited = true;
        Object.assign(a, {
          wbs: v.wbs,
          name: v.name,
          desc: v.desc,
          parent: v.parent,
          assignee: v.assignee,
          durationWd: Number(v.durationWd),
          predecessors: cleanPreds(v.predecessors),
          pred: (v.predecessors[0] || {}).activityId || '',
          dep: (v.predecessors[0] || {}).type || 'FS',
          ms: !!v.ms,
          by: user.name,
          at: rd,
        });
      }
      syncPlannedDates(d, P.id);
    });
    const old = isNew ? null : C.actById[id];
    log(
      isNew ? (v.ms ? 'Milestone created' : 'Activity added') : 'Activity edited',
      'Schedule',
      id,
      old ? `${old.durationWd} wd; ${predText(old.predecessors) || 'no predecessors'}` : '\u2014',
      `${v.durationWd} wd; ${predText(cleanPreds(v.predecessors)) || 'no predecessors'}`,
    );
    toast('success', `${isNew ? 'Added' : 'Saved'} ${id} ${v.name}.`);
    setForm(null);
  };
  const approveBaseline = async () => {
    if (!guard('Schedule', 'a')) return;
    if (C.cpmStale) {
      toast('error', 'The schedule has errors. Fix the errors listed under Schedule check before approving a baseline.');
      return;
    }
    const ok = await confirm({
      title: 'Approve schedule baseline?',
      message: `This records the current CPM dates and float of ${C.acts.length} activities as the approved baseline for ${P.name}. Planned dates are set to the calculated early dates, and float erosion will be measured against this baseline.`,
      ok: 'Approve baseline',
    });
    if (!ok) return;
    update((d) => {
      approveBaselineDb(d, P.id, { date: rd, by: user.name, rd });
    });
    log('Schedule baseline approved', 'Schedule', 'Baseline', P.baseline ? fmtD(P.baseline.date) : '\u2014', fmtD(rd));
    toast('success', 'Schedule baseline approved.');
  };
  const people = [...new Set(C.acts.map((a) => a.assignee))];
  const groups = [...new Set(C.acts.map((a) => a.parent).filter(Boolean))];
  const rows = C.acts.filter(
    (a) =>
      (!fSt || (fSt === 'done' ? a.closed : !a.closed && a.st === fSt)) &&
      (!fWho || a.assignee === fWho) &&
      (!fGroup || a.parent === fGroup) &&
      (!fCrit || a.isCritical || (fCrit === 'near' && a.isNearCritical)) &&
      (!q || `${a.id} ${a.wbs} ${a.name} ${a.assignee} ${a.reason}`.toLowerCase().includes(q.toLowerCase())),
  );
  const delayed = C.acts.filter((a) => !a.closed && ['red', 'yellow'].includes(a.st));
  const tabs = [
    {
      k: 'table',
      label: 'Activity table',
      icon: 'ListTodo',
      count: C.acts.length,
    },
    {
      k: 'gantt',
      label: 'Gantt timeline',
      icon: 'GanttChartSquare',
    },
    {
      k: 'milestones',
      label: 'Milestones',
      icon: 'Milestone',
      count: C.milestones.length,
    },
    {
      k: 'calendar',
      label: 'Calendar',
      icon: 'CalendarDays',
    },
    {
      k: 'chart',
      label: 'Planned vs actual',
      icon: 'ChartNoAxesCombined',
    },
    {
      k: 'lookahead',
      label: 'Look-ahead',
      icon: 'Eye',
    },
    {
      k: 'delayed',
      label: 'Delayed activities',
      icon: 'TriangleAlert',
      count: delayed.length,
    },
    {
      k: 'validation',
      label: 'CPM validation',
      icon: 'Calculator',
    },
    {
      k: 'library',
      label: 'Fragnet library',
      icon: 'Library',
    },
    {
      k: 'import',
      label: 'Import schedule',
      icon: 'Upload',
    },
  ];
  const filters = (
    <Toolbar>
      <SearchBox
        value={q}
        onChange={setQ}
        placeholder="Search ID, WBS, activity, person"
        label="Search activities"
        className="w-full sm:w-72"
      />
      <FilterSelect
        label="Status"
        value={fSt}
        onChange={setFSt}
        options={[
          {
            v: 'red',
            l: 'Delayed',
          },
          {
            v: 'yellow',
            l: 'At Risk',
          },
          {
            v: 'green',
            l: 'On Track',
          },
          {
            v: 'gray',
            l: 'Not Started',
          },
          {
            v: 'done',
            l: 'Completed',
          },
        ]}
      />
      <FilterSelect label="Responsible" value={fWho} onChange={setFWho} options={people} />
      <FilterSelect label="WBS group" value={fGroup} onChange={setFGroup} options={groups} />
      <FilterSelect
        label="Critical path"
        value={fCrit}
        onChange={setFCrit}
        options={[
          { v: 'crit', l: 'Critical only' },
          { v: 'near', l: 'Critical + near-critical' },
        ]}
      />
      {tab === 'table' && <ColumnPicker shown={cpmShown} toggle={toggleCpm} />}
    </Toolbar>
  );
  return (
    <div>
      <PageHead
        icon="CalendarDays"
        title="Schedule monitoring"
        desc="Track planned and actual progress, dependencies, milestones and linked materials. Status is recalculated automatically from progress, dates and procurement."
        actions={
          <>
            <Btn
              icon="Activity"
              onClick={() =>
                setProgress({
                  id: '',
                })
              }
            >
              Update progress
            </Btn>
            <Btn icon="Milestone" onClick={() => startAdd(true)}>
              Create milestone
            </Btn>
            {can('Schedule', 'c') && (
              <Btn icon="Wand2" onClick={() => setWizard(true)}>
                Generate schedule
              </Btn>
            )}
            <Btn v="primary" icon="Plus" onClick={() => startAdd(false)}>
              Add activity
            </Btn>
          </>
        }
      >
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <Chip tone="blue">
            <Icon n="ShieldCheck" s={14} />
            {P.baseline ? `Baseline approved ${fmtD(P.baseline.date)} by ${P.baseline.by}` : 'No approved baseline'}
          </Chip>
          {can('Schedule', 'a') && (
            <Btn size="sm" icon="CircleCheck" onClick={approveBaseline}>
              {P.baseline ? 'Re-baseline schedule' : 'Approve baseline'}
            </Btn>
          )}
          <FinishLine C={C} />
          {can('Schedule', 'e') && (
            <Btn size="sm" icon="Settings2" onClick={() => setSettings(true)}>
              Schedule settings
            </Btn>
          )}
          {C.cpm && <CheckBadge C={C} onOpenAct={setSel} />}
          {P.interimLogic && (
            <Chip tone="orange">
              <Icon n="Info" s={14} />
              Interim logic, pending Hanny
            </Chip>
          )}
          <span className="flex flex-wrap items-center gap-2">
            <NotYetButton icon="FileUp" note="MS Project XML import is planned (main brief §7). Not built in this version.">
              Import MS Project XML
            </NotYetButton>
            <NotYetButton icon="FileDown" note="MS Project XML export is planned (main brief §7). Not built in this version.">
              Export MS Project XML
            </NotYetButton>
            <NotYetButton icon="Printer" note="A3 Gantt PDF export is planned (main brief §6.4). Not built in this version.">
              Print A3 Gantt
            </NotYetButton>
            <NotYetButton icon="Sparkles" note="Learn (adaptive productivity rates) is planned (main brief §8.4). Not built in this version.">
              Learn suggestions
            </NotYetButton>
          </span>
          <span className="text-sub">
            {'Planned '}
            {pct(C.plannedProg, 1)}
            {'; actual '}
            {pct(C.actualProg, 1)}
            {'; variance '}
            {pts(C.sv)}
          </span>
        </div>
        {C.cpmStale && (
          <Notice tone="red" icon="OctagonX" className="mt-3">
            Schedule has errors. Showing the last valid result. Open the schedule check to see what to fix.
          </Notice>
        )}
      </PageHead>
      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Schedule views" />
      {tab === 'table' && (
        <>
          {filters}
          <Table
            caption="Schedule activities"
            rows={rows}
            onRow={(a) => setSel(a.id)}
            cols={[
              ...[
              {
                k: 'id',
                label: 'ID',
                render: (a) => (
                  <span className="font-semibold">
                    {a.id}
                    {a.ms && <Icon n="Milestone" s={14} className="inline ml-1 text-cst" label="Milestone" />}
                    {a.isCritical && (
                      <span className="ml-1 text-[10px] font-bold text-red-700" title="Critical activity">
                        CP
                      </span>
                    )}
                  </span>
                ),
              },
              {
                k: 'wbs',
                label: 'WBS',
                sort: (a) =>
                  a.wbs
                    .split('.')
                    .map((x) => x.padStart(3, '0'))
                    .join('.'),
              },
              {
                k: 'name',
                label: 'Activity',
                tdCls: 'min-w-[220px]',
              },
              {
                k: 'assignee',
                label: 'Assigned',
              },
              {
                k: 'ps',
                label: 'Planned start',
                render: (a) => fmtD(a.ps),
              },
              {
                k: 'pf',
                label: 'Planned finish',
                render: (a) => fmtD(a.pf),
              },
              {
                k: 'planned',
                label: 'Planned %',
                render: (a) => pct(a.planned),
              },
              {
                k: 'actual',
                label: 'Actual %',
                render: (a) => (
                  <div className="w-24">
                    <div className="text-xs mb-0.5">{a.actual}%</div>
                    <ProgressBar value={a.actual} planned={a.planned} color={ST[a.st].dot} label={`${a.name} actual progress`} />
                  </div>
                ),
              },
              {
                k: 'sv',
                label: 'Variance',
                render: (a) => <span className={a.sv < -5 ? 'text-red-700 font-semibold' : ''}>{pts(a.sv)}</span>,
              },
              {
                k: 'st',
                label: 'Status',
                render: (a) => <StatusBadge st={a.st} label={a.label} title={a.reasons.join('; ')} />,
                sort: (a) => -RANK[a.st],
              },
              {
                k: 'links',
                label: 'Materials',
                nosort: true,
                render: (a) => {
                  const n = C.procs.filter((p) => p.act === a.id);
                  return n.length ? (
                    <Chip tone="blue">
                      <Icon n="Link" s={12} />
                      {n.length}
                    </Chip>
                  ) : (
                    '\u2014'
                  );
                },
              },
              ],
              ...cpmCols(C, cpmShown),
            ]}
          />
        </>
      )}
      {tab === 'gantt' && (
        <>
          {filters}
          <Gantt C={C} rows={rows} onOpen={setSel} />
        </>
      )}
      {tab === 'milestones' && <MilestoneView C={C} onOpen={setSel} />}
      {tab === 'calendar' && <CalendarView C={C} onOpen={(r) => openRec(r)} />}
      {tab === 'chart' && <ScheduleCharts C={C} />}
      {tab === 'lookahead' && <LookAhead C={C} onOpen={setSel} />}
      {tab === 'delayed' && <DelayedView C={C} rows={delayed} onOpen={setSel} />}
      {tab === 'validation' && <Validation C={C} />}
      {tab === 'library' && <FragnetLibrary />}
      {tab === 'import' && <ImportSchedule C={C} />}
      {sel && C.actById[sel] && (
        <ActivityPanel
          id={sel}
          onClose={() => setSel(null)}
          onEdit={(a) => {
            if (!guard('Schedule', 'e')) return;
            setForm({
              mode: 'edit',
              id: a.id,
              init: {
                wbs: a.wbs,
                name: a.name,
                desc: a.desc,
                parent: a.parent,
                assignee: a.assignee,
                durationWd: a.durationWd,
                predecessors: (a.predecessors || []).map((x) => ({ ...x })),
                ms: a.ms,
                id: a.id,
              },
            });
          }}
        />
      )}
      <FormModal
        open={!!form}
        onClose={() => setForm(null)}
        title={form ? (form.mode === 'add' ? (form.init.ms ? 'Create milestone' : 'Add activity') : `Edit ${form.id}`) : ''}
        icon={form && form.init.ms ? 'Milestone' : 'ListTodo'}
        fields={form ? activityFields(C, form.id) : []}
        initial={form ? form.init : {}}
        validate={validateActivity}
        onSubmit={saveActivity}
        submitLabel={form && form.mode === 'add' ? 'Add to schedule' : 'Save changes'}
      />
      {progress && <ProgressModal C={C} initId={progress.id} onClose={() => setProgress(null)} />}
      <GeneratorWizard
        open={wizard}
        onClose={() => setWizard(false)}
        onDone={(r) => {
          setWizard(false);
          nav('schedule', { genReport: r });
        }}
      />
      <GenerationReport report={genReport} onClose={() => setGenReport(null)} />
      <ScheduleSettings open={settings} onClose={() => setSettings(false)} P={P} update={update} log={log} toast={toast} guard={guard} />
    </div>
  );
}
export function ProgressModal({ C, initId, onClose }) {
  const { update, guard, toast, log, user, rd } = useApp();
  const [id, setId] = useState(initId || '');
  const a = C.actById[id];
  const [v, setV] = useState({});
  const [errs, setErrs] = useState({});
  useEffect(() => {
    if (a)
      setV({
        actual: a.actual,
        as: a.as,
        af: a.af,
        reason: a.reason,
        note: '',
      });
    setErrs({});
  }, [id]);
  const set = (k, x) =>
    setV((o) => ({
      ...o,
      [k]: x,
    }));
  const save = () => {
    if (!guard('Schedule', 'e')) return;
    const e = {};
    if (!a) e.id = 'Select an activity to update.';
    const val = Number(v.actual);
    if (String(v.actual).trim() === '' || isNaN(val)) e.actual = 'Enter actual progress as a number from 0 to 100.';
    else if (val < 0 || val > 100) e.actual = 'Actual progress must be between 0 and 100.';
    if (val > 0 && !validDate(v.as)) e.as = 'Enter the actual start date because work has started.';
    if (val >= 100 && !validDate(v.af)) e.af = 'Enter the actual finish date for a completed activity.';
    if (validDate(v.as) && v.as > rd) e.as = `Actual start cannot be after the reporting date (${fmtD(rd)}).`;
    if (validDate(v.af) && validDate(v.as) && v.af < v.as) e.af = 'Actual finish must be on or after the actual start.';
    if (validDate(v.af) && val < 100) e.af = 'Remove the actual finish date or set progress to 100%.';
    setErrs(e);
    if (Object.keys(e).length) {
      toast('error', 'Correct the highlighted progress fields and save again.');
      return;
    }
    update((d) => {
      const x = d.activities.find((y) => y.id === a.id);
      Object.assign(x, {
        actual: val,
        as: v.as || '',
        af: val >= 100 ? v.af : '',
        reason: v.reason || '',
        by: user.name,
        at: rd,
      });
    });
    log('Activity progress updated', 'Schedule', a.id, `${a.actual}%`, `${val}%`);
    toast('success', `Progress for ${a.id} updated to ${val}%. Status recalculated.`);
    onClose();
  };
  const preview = a
    ? schedStatus(
        {
          ...a,
          actual: num(v.actual),
          as: v.as,
          af: v.af,
        },
        rd,
        C.procs.filter((p) => p.act === a.id),
      )
    : null;
  return (
    <Modal
      open
      onClose={onClose}
      title="Update activity progress"
      icon="Activity"
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn v="primary" icon="Save" onClick={save}>
            Save progress
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Select
          className="sm:col-span-2"
          label="Activity"
          req
          value={id}
          onChange={setId}
          err={errs.id}
          placeholder="Select an activity…"
          options={C.acts
            .filter((x) => !x.closed)
            .map((x) => ({
              v: x.id,
              l: `${x.id} ${x.name} (${x.actual}%)`,
            }))}
        />
        {a && (
          <>
            <div className="sm:col-span-2 text-sm bg-pg rounded-lg p-3">
              {'Planned '}
              {fmtD(a.ps)}
              {' to '}
              {fmtD(a.pf)}
              {'; planned progress at '}
              {fmtD(rd)}
              {': '}
              <b>{pct(a.planned, 1)}</b>
              {'. Current status: '}
              <StatusBadge st={a.st} label={a.label} />
            </div>
            <Input
              label="Actual progress (%)"
              type="number"
              min={0}
              max={100}
              req
              value={v.actual}
              onChange={(x) => set('actual', x)}
              err={errs.actual}
            />
            <div className="flex items-end pb-1">
              {preview && (
                <span className="text-sm">
                  {'New status: '}
                  <StatusBadge st={preview.st} label={preview.label} title={preview.reasons.join('; ')} />
                </span>
              )}
            </div>
            <Input label="Actual start" type="date" value={v.as} onChange={(x) => set('as', x)} err={errs.as} />
            <Input
              label="Actual finish"
              type="date"
              value={v.af}
              onChange={(x) => set('af', x)}
              err={errs.af}
              hint="Only when progress is 100%."
            />
            <TextArea
              className="sm:col-span-2"
              label="Delay reason (if behind schedule)"
              value={v.reason}
              onChange={(x) => set('reason', x)}
              rows={2}
            />
            <TextArea
              className="sm:col-span-2"
              label="Site accomplishment note"
              value={v.note}
              onChange={(x) => set('note', x)}
              rows={2}
              hint="For example: poured 6 of 8 column jackets on Level 2."
            />
          </>
        )}
      </div>
    </Modal>
  );
}
export function ActivityPanel({ id, onClose, onEdit }) {
  const { C, db, update, guard, toast, confirm, log, user, openCA, openRec, rd, can } = useApp();
  const a = C.actById[id];
  const [prog, setProg] = useState(false);
  const [link, setLink] = useState('');
  const [delay, setDelay] = useState(false);
  if (!a) return null;
  const linked = C.procs.filter((p) => p.act === a.id);
  const linkable = C.procs.filter((p) => p.act !== a.id && !p.closed);
  const costs = C.costs.filter((c) => c.act === a.id);
  const dcs = C.delayCosts.filter((d) => d.act === a.id);
  const cas = C.actions.filter((x) => x.related === a.id);
  const succ = C.acts.filter((x) => (x.predecessors || []).some((p) => p.activityId === a.id));
  const preds = (a.predecessors || []).map((p) => ({ ...p, act: C.actById[p.activityId] }));
  const r = a.cpm;
  const bTF = C.cpmBaseline && C.cpmBaseline.acts[a.id] ? C.cpmBaseline.acts[a.id].TF : null;
  const bl = C.P.baseline && C.P.baseline.acts && C.P.baseline.acts[a.id];
  const doLink = () => {
    if (!guard('Schedule', 'e')) return;
    if (!link) {
      toast('error', 'Select a procurement item to link.');
      return;
    }
    const p = C.procById[link];
    update((d) => {
      d.procurements.find((x) => x.id === link).act = a.id;
    });
    log('Procurement item linked to activity', 'Schedule', a.id, p.act || '\u2014', `${link} \u2192 ${a.id}`);
    toast(
      'success',
      `${p.item} is now linked to ${a.id}. Required-on-site date ${fmtD(p.required)} is compared with the planned start ${fmtD(a.ps)}.`,
    );
    setLink('');
  };
  const unlink = async (p) => {
    if (!guard('Schedule', 'e')) return;
    if (
      !(await confirm({
        title: 'Remove link?',
        message: `Unlink ${p.item} from ${a.name}? The activity will no longer be checked against this material.`,
        ok: 'Remove link',
        danger: true,
      }))
    )
      return;
    update((d) => {
      d.procurements.find((x) => x.id === p.id).act = '';
    });
    log('Procurement link removed', 'Schedule', a.id, p.id, '\u2014');
    toast('success', 'Link removed.');
  };
  const del = async () => {
    if (!guard('Schedule', 'd')) return;
    if (
      !(await confirm({
        title: `Delete ${a.id}?`,
        message: `Delete "${a.name}" from the schedule? Linked procurement and cost items will be unlinked.${succ.length ? ` These activities lose their link to ${a.id} and will be rescheduled: ${succ.map((s) => s.id).join(', ')}.` : ''} This cannot be undone.`,
        ok: 'Delete activity',
        danger: true,
      }))
    )
      return;
    update((d) => {
      d.activities = d.activities.filter((x) => x.id !== a.id);
      d.procurements.forEach((p) => {
        if (p.act === a.id) p.act = '';
      });
      d.costs.forEach((c) => {
        if (c.act === a.id) c.act = '';
      });
      d.activities.forEach((x) => {
        if (x.pred === a.id) x.pred = '';
        if (x.predecessors) x.predecessors = x.predecessors.filter((p) => p.activityId !== a.id);
      });
      syncPlannedDates(d, C.P.id);
    });
    log('Activity deleted', 'Schedule', a.id, a.name, '\u2014');
    toast('success', `${a.id} deleted.`);
    onClose();
  };
  const weeksLate = Math.max(0, Math.ceil(diff(a.pf, rd) / 7));
  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={`${a.id} ${a.name}`}
      icon={a.ms ? 'Milestone' : 'ListTodo'}
      subtitle={`WBS ${a.wbs}; ${a.parent || 'No parent group'}${a.isCritical ? '; critical activity' : ''}`}
      footer={
        <>
          {can('Schedule', 'd') && (
            <Btn v="danger" icon="Trash2" onClick={del}>
              Delete
            </Btn>
          )}
          <Btn icon="Pencil" onClick={() => onEdit(a)}>
            Edit activity
          </Btn>
          <Btn
            icon="PhilippinePeso"
            onClick={() => {
              if (can('Cost', 'c') || can('Schedule', 'e')) setDelay(true);
              else guard('Cost', 'c');
            }}
          >
            Record delay cost
          </Btn>
          <Btn
            v="orange"
            icon="Wrench"
            onClick={() =>
              openCA({
                source: 'Schedule',
                related: a.id,
                alert: `${a.name}: ${a.reasons[0]}`,
                problem: a.reason || a.reasons[0],
                action: '',
                priority: a.st === 'red' ? 'High' : 'Medium',
              })
            }
          >
            Assign corrective action
          </Btn>
          <Btn v="primary" icon="Activity" onClick={() => setProg(true)}>
            Update progress
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div
            className="rounded-lg border p-3"
            style={{
              borderColor: ST[a.st].bd,
              background: ST[a.st].bg,
            }}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <StatusBadge st={a.st} label={a.label} size="lg" />
              <span className="text-sm">
                {'Planned '}
                {pct(a.planned, 1)}
                {'; actual '}
                {a.actual}
                {'%; variance '}
                {pts(a.sv)}
              </span>
            </div>
            <ul className="mt-2 text-sm list-disc pl-5">
              {a.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
          <DL
            items={[
              ['Description', a.desc],
              ['Assigned person', a.assignee],
              ['Planned start', fmtD(a.ps)],
              ['Planned finish', fmtD(a.pf)],
              ['Actual start', fmtD(a.as)],
              ['Actual finish', fmtD(a.af)],
              ['Duration', a.ms ? 'Milestone (0 working days)' : `${a.durationWd} working days`],
              ['Remaining duration', r ? `${r.remainingWd} working days` : `${a.remaining} days`],
              [
                'Predecessors',
                preds.length ? preds.map((p) => `${p.activityId} ${p.act ? p.act.name : '(missing)'} ${p.type}+${p.lagWd}`).join('; ') : 'None',
              ],
              ['Successors', succ.length ? succ.map((s) => s.id).join(', ') : 'None'],
              ['Early start / finish (ES / EF)', r ? `${fmtD(r.esDate)} to ${fmtD(r.efDate)}` : 'Not calculated'],
              ['Late start / finish (LS / LF)', r && r.TF != null ? `${fmtD(r.lsDate)} to ${fmtD(r.lfDate)}` : 'n/a'],
              ['Total float', r ? <FloatValue v={r.TF} /> : 'n/a'],
              ['Free float', r ? <FloatValue v={r.FF} /> : 'n/a'],
              ['Baseline total float', bTF == null ? 'No baseline' : <FloatValue v={bTF} />],
              ['Float erosion', C.erosion[a.id] == null ? 'n/a' : `${C.erosion[a.id]} working days`],
              ['Critical path', <CritTag a={a} />],
              ...(a.generated
                ? [
                    ['Source fragnet', `${a.sourceFragnetId}:${a.sourceCode} (library ${a.libraryVersion})`],
                    ['Instance', a.instanceKey],
                    [
                      'Quantity and rate used',
                      a.quantity != null ? `${a.quantity} ${a.unit} at ${a.rateUsed} ${a.unit}/crew-day × ${a.crewsUsed} crew(s)` : `Fixed duration${a.basis ? ` (basis: ${a.basis})` : ''}`,
                    ],
                  ]
                : []),
              ['Planned progress', pct(a.planned, 1)],
              ['Actual progress', `${a.actual}%`],
              ['Schedule variance', pts(a.sv)],
              [
                'Baseline finish',
                bl
                  ? `${fmtD(bl.pf)} (${diff(bl.pf, a.pf) > 0 ? '+' : ''}${diff(bl.pf, a.pf)} days)`
                  : C.P.baseline
                    ? 'Approved baseline (original dates)'
                    : 'No baseline',
              ],
              ['Milestone', a.ms ? 'Yes' : 'No'],
              ['Delay reason', a.reason || 'None recorded'],
              ['Corrective action', cas.length ? cas.map((x) => `${x.id} (${x.eff})`).join(', ') : 'None'],
              ['Last updated by', a.by],
              ['Last update date', fmtD(a.at)],
            ]}
          />
          {succ.length > 0 && a.st === 'red' && (
            <Notice tone="yellow" icon="TriangleAlert">
              {'This delay may affect '}
              {pl(succ.length, 'successor activity', 'successor activities')}
              {': '}
              {succ.map((s) => `${s.id} ${s.name}`).join('; ')}.
            </Notice>
          )}
        </div>
        <div className="space-y-4">
          <Card title="Linked procurement" icon="Package" bodyClass="p-3">
            {linked.length === 0 ? (
              <p className="text-sm text-sub">
                No materials linked. Link items so PMS can check delivery against the planned start.
              </p>
            ) : (
              <ul className="space-y-2">
                {linked.map((p) => (
                  <li key={p.id} className="rounded-lg border border-line p-2 text-sm">
                    <div className="flex justify-between gap-2">
                      <RecLink
                        refObj={{
                          type: 'proc',
                          id: p.id,
                        }}
                      >
                        {p.id} {p.item}
                      </RecLink>
                      <IconBtn icon="X" s={14} label={`Unlink ${p.item}`} onClick={() => unlink(p)} className="p-1" />
                    </div>
                    <div className="text-xs text-sub">
                      {'Required '}
                      {fmtD(p.required)}
                      {'; expected '}
                      {fmtD(p.expected)}
                      {'; '}
                      {p.actualDate ? `delivered ${fmtD(p.actualDate)}` : 'not delivered'}
                    </div>
                    <div className="mt-1">
                      <StatusBadge st={p.st} label={p.label} title={p.reasons.join('; ')} />
                    </div>
                    {p.st !== 'green' && !p.closed && <div className="text-xs mt-1 text-slate-700">{p.reasons[0]}</div>}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2 mt-3 items-end">
              <Select
                className="flex-1"
                label="Link a procurement item"
                value={link}
                onChange={setLink}
                placeholder="Select item…"
                options={linkable.map((p) => ({
                  v: p.id,
                  l: `${p.id} ${p.item}`,
                }))}
              />
              <Btn icon="Link" onClick={doLink}>
                Link
              </Btn>
            </div>
          </Card>
          <Card title="Linked cost items" icon="WalletCards" bodyClass="p-3">
            {costs.length === 0 ? (
              <p className="text-sm text-sub">No cost items linked.</p>
            ) : (
              <ul className="space-y-1.5">
                {costs.map((c) => (
                  <li key={c.id} className="text-sm flex justify-between gap-2">
                    <RecLink
                      refObj={{
                        type: 'cost',
                        id: c.id,
                      }}
                    >
                      {c.code} {c.desc}
                    </RecLink>
                    <StatusBadge st={c.st} label={c.label} />
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 text-sm font-semibold text-navy">Delay cost effects</div>
            {dcs.length === 0 ? (
              <p className="text-xs text-sub">
                None recorded.
                {a.st === 'red' && weeksLate > 0
                  ? ` Possible overhead effect at ${peso(db.settings.delayCostPerWeek)} per week: ${peso(weeksLate * db.settings.delayCostPerWeek)} (${pl(weeksLate, 'week')}).`
                  : ''}
              </p>
            ) : (
              <ul className="text-xs space-y-1">
                {dcs.map((d) => (
                  <li key={d.id}>
                    {d.id}
                    {': '}
                    {peso(d.amount)} {d.type.toLowerCase()}
                    {' \u2014 '}
                    <b>{d.status}</b>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      {prog && <ProgressModal C={C} initId={a.id} onClose={() => setProg(false)} />}
      {delay && <DelayCostModal C={C} act={a} onClose={() => setDelay(false)} />}
    </Modal>
  );
}
export function DelayCostModal({ C, act, onClose }) {
  const { db, update, toast, log, user, rd, can } = useApp();
  const weeks = Math.max(1, Math.ceil(Math.max(0, diff(act.pf, rd)) / 7));
  const typeCost = {
    Labor: 'Labor',
    Equipment: 'Equipment',
    'Site overhead': 'Site overhead',
  };
  const def = C.costs.find((c) => c.category === 'Site overhead');
  return (
    <FormModal
      open
      onClose={onClose}
      title={`Record delay cost for ${act.id}`}
      icon="PhilippinePeso"
      submitLabel="Record delay cost"
      intro={
        <Notice tone="yellow" icon="TriangleAlert">
          {'Delay costs are held as '}
          <b>pending</b>
          {
            ' until approved by a Project Manager or Cost Controller. Approved amounts are added to the forecast of the selected cost item. Suggested overhead effect: '
          }
          {peso(weeks * db.settings.delayCostPerWeek)}
          {' for '}
          {pl(weeks, 'week')}.
        </Notice>
      }
      initial={{
        type: 'Site overhead',
        costId: def ? def.id : '',
        amount: weeks * db.settings.delayCostPerWeek,
        note: `Delay of ${act.name}`,
        approve: false,
      }}
      fields={[
        {
          k: 'type',
          label: 'Delay cost type',
          type: 'select',
          req: true,
          options: Object.keys(typeCost),
        },
        {
          k: 'costId',
          label: 'Charge to cost item',
          type: 'select',
          req: true,
          options: (v) =>
            C.costs
              .filter((c) => c.category === typeCost[v.type] || c.category === v.type)
              .concat(C.costs.filter((c) => c.category !== typeCost[v.type]))
              .map((c) => ({
                v: c.id,
                l: `${c.code} ${c.desc}`,
              })),
        },
        {
          k: 'amount',
          label: 'Amount',
          type: 'peso',
          req: true,
          min: 1,
        },
        {
          k: 'note',
          label: 'Basis and justification',
          type: 'textarea',
          req: true,
        },
        ...(can('Cost', 'a')
          ? [
              {
                k: 'approve',
                label: 'Approve now and update the forecast',
                type: 'checkbox',
              },
            ]
          : []),
      ]}
      onSubmit={(v) => {
        const id = nextId(db.delayCosts, 'DC-');
        update((d) => {
          d.delayCosts.push({
            id,
            pid: C.P.id,
            act: act.id,
            costId: v.costId,
            type: v.type,
            amount: num(v.amount),
            status: v.approve ? 'Approved' : 'Pending',
            date: rd,
            by: user.name,
            note: v.note,
          });
        });
        log('Delay cost recorded', 'Cost', id, '\u2014', `${peso(v.amount)} (${v.approve ? 'approved' : 'pending'})`);
        toast(
          'success',
          v.approve
            ? `Delay cost ${id} approved; forecast updated by ${peso(v.amount)}.`
            : `Delay cost ${id} recorded and awaiting approval.`,
        );
        onClose();
      }}
    />
  );
}
export function Gantt({ C, rows, onOpen }) {
  const [zoom, setZoom] = useState('month');
  const dayW = {
    week: 9,
    month: 3.2,
    quarter: 1.5,
  }[zoom];
  const H = 36,
    nameW = 250;
  if (!rows.length)
    return <Empty icon="GanttChartSquare" title="No activities to display" text="Change the filters or add an activity." />;
  // Forecast bars come from the CPM engine; ps/pf are the baseline planned dates (design D16).
  const fs = (a) => (a.cpm ? a.cpm.esDate : a.ps);
  const ff = (a) => (a.cpm ? a.cpm.efDate : a.pf);
  const lf = (a) => (a.cpm && a.cpm.TF > 0 ? a.cpm.lfDate : ff(a));
  const allDates = rows.flatMap((a) => [a.ps, a.pf, fs(a), ff(a), lf(a)]).filter(validDate).sort();
  const start = addDays(allDates[0], -7);
  const end = addDays(allDates[allDates.length - 1], 10);
  const days = diff(start, end) + 1,
    W = days * dayW;
  const x = (s) => diff(start, s) * dayW;
  const months = [];
  {
    let d = D(start);
    d.setDate(1);
    while (iso(d) <= end) {
      const s = iso(d);
      months.push({
        s,
        label: `${MON[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
        x: Math.max(0, x(s)),
      });
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
  }
  const idx = Object.fromEntries(rows.map((a, i) => [a.id, i]));
  const bl = C.P.baseline && C.P.baseline.acts;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-3 text-xs text-sub">
        <FilterSelect
          label="Zoom"
          value={zoom}
          onChange={(z) => setZoom(z || 'month')}
          all="Month"
          options={[
            {
              v: 'week',
              l: 'Week',
            },
            {
              v: 'quarter',
              l: 'Quarter',
            },
          ]}
        />
        <span className="flex items-center gap-1">
          <span className="inline-block w-5 h-2.5 rounded bg-slate-300" />
          Forecast (CPM)
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-5 h-2.5 rounded bg-slate-300 ring-2 ring-red-600" />
          Critical
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-5 h-[3px] bg-sky-400" />
          Total float
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-5 h-0.5 bg-slate-400" />
          Baseline (planned)
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-5 h-2.5 rounded bg-navy" />
          Actual progress (colored by status)
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-5 h-0.5 bg-slate-500" />
          Actual dates
        </span>
        <span className="flex items-center gap-1">
          <Icon n="Milestone" s={14} className="text-cst" />
          Milestone
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-0.5 h-3 bg-cst" />
          Reporting date
        </span>
        <span className="flex items-center gap-1">
          <Icon n="ArrowRight" s={14} />
          Dependency
        </span>
      </div>
      <div
        className="border border-line rounded-xl overflow-auto bg-white"
        style={{
          maxHeight: 620,
        }}
        role="img"
        aria-label={`Gantt chart of ${rows.length} activities from ${fmtD(start)} to ${fmtD(end)}`}
      >
        <div
          style={{
            width: nameW + W,
            position: 'relative',
          }}
        >
          <div
            className="flex sticky top-0 z-20 bg-pg border-b border-line"
            style={{
              height: 30,
            }}
          >
            <div
              className="sticky left-0 z-30 bg-pg border-r border-line px-3 text-xs font-semibold flex items-center"
              style={{
                width: nameW,
                minWidth: nameW,
              }}
            >
              Activity
            </div>
            <div
              className="relative"
              style={{
                width: W,
              }}
            >
              {months.map((m) => (
                <div
                  key={m.s}
                  className="absolute top-0 h-full border-l border-line text-[11px] text-sub pl-1 flex items-center"
                  style={{
                    left: m.x,
                  }}
                >
                  {m.label}
                </div>
              ))}
            </div>
          </div>
          <div className="relative">
            <svg
              className="absolute top-0 pointer-events-none"
              style={{
                left: nameW,
              }}
              width={W}
              height={rows.length * H}
              aria-hidden="true"
            >
              <defs>
                <marker id="arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                  <path d="M0,0 L6,3 L0,6 z" fill="#64748B" />
                </marker>
                <marker id="arrc" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                  <path d="M0,0 L6,3 L0,6 z" fill="#DC2626" />
                </marker>
              </defs>
              {months.map((m) => (
                <line key={m.s} x1={m.x} x2={m.x} y1={0} y2={rows.length * H} stroke="#EEF2F7" />
              ))}
              {rows.flatMap((a) =>
                (a.predecessors || []).map((l) => {
                  const p = C.actById[l.activityId];
                  if (!p || idx[p.id] == null) return null;
                  const ss = l.type === 'SS';
                  const x1 = x(ss ? fs(p) : ff(p)) + (ss || p.ms ? 0 : dayW),
                    y1 = idx[p.id] * H + H / 2,
                    x2 = x(fs(a)),
                    y2 = idx[a.id] * H + H / 2;
                  const mx = x1 + 6;
                  const crit = a.isCritical && p.isCritical;
                  return (
                    <path
                      key={`${p.id}>${a.id}`}
                      d={`M${x1},${y1} H${mx} V${y2} H${Math.max(x2 - 1, mx)}`}
                      fill="none"
                      stroke={crit ? '#DC2626' : '#94A3B8'}
                      strokeWidth={crit ? 1.5 : 1}
                      markerEnd={crit ? 'url(#arrc)' : 'url(#arr)'}
                    />
                  );
                }),
              )}
              <line x1={x(C.rd)} x2={x(C.rd)} y1={0} y2={rows.length * H} stroke="#F58220" strokeWidth="2" />
            </svg>
            {rows.map((a) => {
              const b = bl && bl[a.id];
              return (
                <div
                  key={a.id}
                  className="flex border-b border-slate-100 hover:bg-sky2/60"
                  style={{
                    height: H,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onOpen(a.id)}
                    className="sticky left-0 z-10 bg-white border-r border-line px-3 text-left text-xs truncate flex items-center gap-1.5 hover:text-brand"
                    style={{
                      width: nameW,
                      minWidth: nameW,
                    }}
                    title={`${a.id} ${a.name}: ${a.label}`}
                  >
                    <Icon
                      n={ST[a.st].icon}
                      s={14}
                      style={{
                        color: ST[a.st].dot,
                      }}
                    />
                    <span className="font-semibold">{a.id}</span>
                    <span className="truncate">{a.name}</span>
                  </button>
                  <div
                    className="relative"
                    style={{
                      width: W,
                    }}
                  >
                    {validDate(a.ps) && validDate(a.pf) && (
                      <div
                        className="absolute h-0.5 bg-slate-400"
                        style={{
                          left: x(a.ps),
                          width: Math.max(2, (diff(a.ps, a.pf) + 1) * dayW),
                          top: 5,
                        }}
                        title={`Baseline (planned) ${fmtD(a.ps)} to ${fmtD(a.pf)}${b && (b.ps !== a.ps || b.pf !== a.pf) ? `; original baseline ${fmtD(b.ps)} to ${fmtD(b.pf)}` : ''}`}
                      />
                    )}
                    {a.cpm && a.cpm.TF > 0 && (
                      <div
                        className="absolute h-[3px] bg-sky-400 rounded"
                        style={{
                          left: x(ff(a)) + dayW,
                          width: Math.max(2, diff(ff(a), lf(a)) * dayW),
                          top: 14,
                        }}
                        title={`Total float ${a.cpm.TF} working days (late finish ${fmtD(a.cpm.lfDate)})`}
                      />
                    )}
                    {a.ms ? (
                      <button
                        type="button"
                        onClick={() => onOpen(a.id)}
                        className="absolute w-3.5 h-3.5 rotate-45 border-2"
                        style={{
                          left: x(fs(a)) - 7,
                          top: H / 2 - 7,
                          background: a.actual >= 100 ? '#0B3A6E' : '#FFF1E6',
                          borderColor: a.isCritical ? '#DC2626' : ST[a.st].dot,
                        }}
                        title={`${a.name}: forecast ${fmtD(fs(a))}${a.isCritical ? ', critical' : ''} (${a.label})`}
                        aria-label={`Milestone ${a.name}`}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpen(a.id)}
                        className={`absolute rounded bg-slate-300 overflow-hidden ${a.isCritical ? 'ring-2 ring-red-600' : ''}`}
                        style={{
                          left: x(fs(a)),
                          width: Math.max(4, (diff(fs(a), ff(a)) + 1) * dayW),
                          top: 9,
                          height: 12,
                        }}
                        title={`${a.name}: forecast ${fmtD(fs(a))} to ${fmtD(ff(a))}${a.cpm && a.cpm.TF != null ? `; total float ${a.cpm.TF} working days` : ''}${a.isCritical ? '; critical' : ''}; planned ${fmtD(a.ps)} to ${fmtD(a.pf)}; actual ${a.actual}% (${a.label})`}
                        aria-label={`${a.name} bar`}
                      >
                        <span
                          className="block h-full"
                          style={{
                            width: `${a.actual}%`,
                            background: a.closed && a.st === 'green' ? '#0B3A6E' : ST[a.st].dot,
                          }}
                        />
                      </button>
                    )}
                    {!a.ms && validDate(a.as) && (
                      <div
                        className="absolute h-[3px] bg-slate-600 rounded"
                        style={{
                          left: x(a.as),
                          width: Math.max(2, (diff(a.as, validDate(a.af) ? a.af : C.rd) + 1) * dayW),
                          top: 25,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
export function MilestoneView({ C, onOpen }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
      {C.milestones.map((m) => (
        <button
          type="button"
          key={m.id}
          onClick={() => onOpen(m.id)}
          className="text-left bg-white border border-line rounded-xl p-4 hover:border-brand"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-semibold text-navy">
              <Icon n="Milestone" s={20} className="text-cst" />
              {m.id}
            </span>
            <StatusBadge st={m.st} label={m.label} />
          </div>
          <div className="mt-2 font-cond text-lg font-semibold">{m.name}</div>
          <div className="text-sm text-sub">
            {'Planned '}
            {fmtD(m.pf)}
            {validDate(m.af)
              ? `; achieved ${fmtD(m.af)}`
              : `; ${diff(C.rd, m.pf) >= 0 ? `${diff(C.rd, m.pf)} days remaining` : `${-diff(C.rd, m.pf)} days overdue`}`}
          </div>
          {(m.predecessors || [])[0] && (
            <div className="text-xs text-sub mt-1">
              {'Depends on '}
              {m.predecessors[0].activityId} {C.actById[m.predecessors[0].activityId] ? C.actById[m.predecessors[0].activityId].name : ''}
            </div>
          )}
        </button>
      ))}
      {C.milestones.length === 0 && (
        <Empty icon="Milestone" title="No milestones" text="Use Create milestone to add key dates." />
      )}
    </div>
  );
}
export function CalendarView({ C, onOpen }) {
  const [m, setM] = useState(C.rd.slice(0, 7));
  const first = D(m + '-01');
  const y = first.getFullYear(),
    mo = first.getMonth();
  const startDow = (first.getDay() + 6) % 7;
  const daysIn = new Date(y, mo + 1, 0).getDate();
  const cells = [...Array(Math.ceil((startDow + daysIn) / 7) * 7)].map((_, i) => {
    const dn = i - startDow + 1;
    return dn >= 1 && dn <= daysIn ? `${m}-${pad(dn)}` : null;
  });
  const ev = {};
  const add = (d, e) => {
    if (d && d.startsWith(m)) (ev[d] = ev[d] || []).push(e);
  };
  C.acts.forEach((a) => {
    if (a.ms)
      add(a.pf, {
        t: `${a.name}`,
        icon: 'Milestone',
        st: a.st,
        ref: {
          type: 'act',
          id: a.id,
        },
      });
    else {
      add(a.ps, {
        t: `Start: ${a.name}`,
        icon: 'Flag',
        st: a.st,
        ref: {
          type: 'act',
          id: a.id,
        },
      });
      add(a.pf, {
        t: `Finish: ${a.name}`,
        icon: 'CircleCheck',
        st: a.st,
        ref: {
          type: 'act',
          id: a.id,
        },
      });
    }
  });
  C.procs.forEach((p) => {
    if (!p.closed) {
      add(p.required, {
        t: `Required: ${p.item}`,
        icon: 'Package',
        st: p.st,
        ref: {
          type: 'proc',
          id: p.id,
        },
      });
      add(p.expected, {
        t: `Delivery: ${p.item}`,
        icon: 'Truck',
        st: p.st,
        ref: {
          type: 'proc',
          id: p.id,
        },
      });
    }
  });
  const shift = (n) => {
    const d = new Date(y, mo + n, 1);
    setM(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };
  return (
    <Card
      title={`${MONTHS[mo]} ${y}`}
      icon="CalendarDays"
      actions={
        <>
          <IconBtn icon="ChevronLeft" label="Previous month" onClick={() => shift(-1)} />
          <Btn size="sm" onClick={() => setM(C.rd.slice(0, 7))}>
            Reporting month
          </Btn>
          <IconBtn icon="ChevronRight" label="Next month" onClick={() => shift(1)} />
        </>
      }
    >
      <div className="overflow-x-auto">
        <div className="grid grid-cols-7 gap-px bg-line border border-line rounded-lg overflow-hidden min-w-[720px]">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <div key={d} className="bg-pg text-xs font-semibold text-center py-1.5">
              {d}
            </div>
          ))}
          {cells.map((c, i) => (
            <div key={i} className={`bg-white min-h-[96px] p-1 ${c === C.rd ? 'ring-2 ring-inset ring-cst' : ''}`}>
              {c && (
                <div className="text-xs font-semibold text-sub mb-1">
                  {+c.slice(8)}
                  {c === C.rd && <span className="ml-1 text-cst">Reporting date</span>}
                </div>
              )}
              {c &&
                (ev[c] || []).slice(0, 4).map((e, j) => (
                  <button
                    type="button"
                    key={j}
                    onClick={() => onOpen(e.ref)}
                    className="w-full text-left flex items-center gap-1 text-[11px] leading-tight rounded px-1 py-0.5 mb-0.5 truncate"
                    style={{
                      background: ST[e.st].bg,
                      color: ST[e.st].fg,
                    }}
                    title={e.t}
                  >
                    <Icon n={e.icon} s={12} />
                    {e.t}
                  </button>
                ))}
              {c && (ev[c] || []).length > 4 && (
                <div className="text-[11px] text-sub">
                  +{ev[c].length - 4}
                  {' more'}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
export function ScheduleCharts({ C }) {
  const curve = sCurve(C.acts, C.P, C.rd);
  const bars = C.acts
    .filter((a) => !a.ms && a.planned > 0 && !(a.closed && a.st === 'green'))
    .map((a) => ({
      name: a.id,
      full: a.name,
      planned: +a.planned.toFixed(0),
      actual: a.actual,
    }));
  return (
    <div className="grid grid-cols-1 gap-4">
      <ChartBox
        title="Planned versus actual progress (S-curve)"
        icon="ChartNoAxesCombined"
        height={300}
        summary={`At ${fmtD(C.rd)} the project is ${pct(C.plannedProg, 1)} planned and ${pct(C.actualProg, 1)} actual.`}
        render={() => (
          <RC.ResponsiveContainer>
            <RC.LineChart
              data={curve}
              margin={{
                top: 8,
                right: 16,
                left: -8,
                bottom: 0,
              }}
            >
              <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
              <RC.XAxis dataKey="label" tick={tickStyle} />
              <RC.YAxis domain={[0, 100]} unit="%" tick={tickStyle} />
              <RC.Tooltip {...tipStyle} formatter={(v) => (v == null ? '\u2014' : `${v}%`)} />
              <RC.Legend
                wrapperStyle={{
                  fontSize: 12,
                }}
              />
              <RC.Line
                dataKey="planned"
                name="Planned"
                stroke={CHART_COLORS.planned}
                strokeDasharray="6 4"
                strokeWidth={2}
                dot={false}
              />
              <RC.Line
                dataKey="actual"
                name="Actual"
                stroke={CHART_COLORS.actual}
                strokeWidth={2.5}
                dot={{
                  r: 3,
                }}
              />
            </RC.LineChart>
          </RC.ResponsiveContainer>
        )}
      />
      <ChartBox
        title="Planned versus actual by activity"
        icon="BarChart3"
        desc="Activities that should have started by the reporting date"
        height={320}
        summary={`${bars.length} activities shown.`}
        render={() => (
          <RC.ResponsiveContainer>
            <RC.BarChart
              data={bars}
              margin={{
                top: 8,
                right: 8,
                left: -12,
                bottom: 0,
              }}
            >
              <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
              <RC.XAxis dataKey="name" tick={tickStyle} />
              <RC.YAxis domain={[0, 100]} unit="%" tick={tickStyle} />
              <RC.Tooltip
                {...tipStyle}
                formatter={(v) => `${v}%`}
                labelFormatter={(l, p) => (p && p[0] ? `${l} ${p[0].payload.full}` : l)}
              />
              <RC.Legend
                wrapperStyle={{
                  fontSize: 12,
                }}
              />
              <RC.Bar dataKey="planned" name="Planned %" fill="#CBD5E1" />
              <RC.Bar dataKey="actual" name="Actual %" fill={CHART_COLORS.actual} />
            </RC.BarChart>
          </RC.ResponsiveContainer>
        )}
      />
    </div>
  );
}
export function LookAhead({ C, onOpen }) {
  const { db } = useApp();
  const [n, setN] = useState(db.settings.lookahead || 21);
  const until = addDays(C.rd, num(n));
  const rows = C.acts
    .filter((a) => !a.closed && a.ps <= until && a.pf >= C.rd)
    .map((a) => {
      const mats = C.procs.filter((p) => p.act === a.id && !p.closed);
      return {
        ...a,
        mats,
        ready: mats.every((p) => p.st === 'green'),
      };
    });
  return (
    <div>
      <Toolbar>
        <FilterSelect
          label="Look-ahead window"
          value={String(n)}
          onChange={(v) => setN(v || 21)}
          all="21 days"
          options={[
            {
              v: '14',
              l: '14 days',
            },
            {
              v: '28',
              l: '28 days',
            },
            {
              v: '42',
              l: '42 days',
            },
          ]}
        />
        <span className="text-sm text-sub">
          {fmtD(C.rd)}
          {' to '}
          {fmtD(until)}
          {': '}
          {pl(rows.length, 'activity', 'activities')}; material readiness checked automatically.
        </span>
      </Toolbar>
      <Table
        caption="Look-ahead schedule"
        rows={rows}
        onRow={(a) => onOpen(a.id)}
        empty="No activities in the look-ahead window."
        cols={[
          {
            k: 'id',
            label: 'ID',
          },
          {
            k: 'name',
            label: 'Activity',
            tdCls: 'min-w-[200px]',
          },
          {
            k: 'assignee',
            label: 'Assigned',
          },
          {
            k: 'ps',
            label: 'Start',
            render: (a) => fmtD(a.ps),
          },
          {
            k: 'pf',
            label: 'Finish',
            render: (a) => fmtD(a.pf),
          },
          {
            k: 'actual',
            label: 'Actual',
            render: (a) => `${a.actual}%`,
          },
          {
            k: 'mats',
            label: 'Required materials',
            nosort: true,
            tdCls: 'min-w-[240px]',
            render: (a) =>
              a.mats.length ? (
                <ul className="space-y-1">
                  {a.mats.map((p) => (
                    <li key={p.id} className="flex items-center gap-1.5 text-xs">
                      <StatusBadge st={p.st} label={p.label} />
                      <span>{p.item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-xs text-sub">None linked</span>
              ),
          },
          {
            k: 'ready',
            label: 'Material readiness',
            render: (a) =>
              a.ready ? (
                <StatusBadge st="green" label="Ready" />
              ) : (
                <StatusBadge
                  st={a.mats.some((p) => p.st === 'red') ? 'red' : 'yellow'}
                  label={a.mats.some((p) => p.st === 'red') ? 'Not Ready' : 'At Risk'}
                />
              ),
            sort: (a) => (a.ready ? 1 : 0),
          },
          {
            k: 'st',
            label: 'Status',
            render: (a) => <StatusBadge st={a.st} label={a.label} title={a.reasons.join('; ')} />,
            sort: (a) => -RANK[a.st],
          },
        ]}
      />
    </div>
  );
}
export function DelayedView({ C, rows, onOpen }) {
  const { openCA } = useApp();
  if (!rows.length)
    return (
      <Empty
        icon="CircleCheck"
        title="No delayed or at-risk activities"
        text="Every active activity is within 5 points of planned progress and has confirmed materials."
      />
    );
  return (
    <div className="space-y-3">
      {[...rows]
        .sort((a, b) => RANK[b.st] - RANK[a.st] || a.sv - b.sv)
        .map((a) => {
          const cas = C.actions.filter((x) => x.related === a.id);
          const succ = C.acts.filter((x) => (x.predecessors || []).some((p) => p.activityId === a.id));
          return (
            <div
              key={a.id}
              className="bg-white border rounded-xl p-4"
              style={{
                borderColor: ST[a.st].bd,
                borderLeftWidth: 4,
                borderLeftColor: ST[a.st].dot,
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge st={a.st} label={a.label} />
                    <span className="font-semibold">
                      {a.id} {a.name}
                    </span>
                    {a.isCritical && <Chip tone="orange">Critical path</Chip>}
                  </div>
                  <div className="text-sm text-sub mt-1">
                    {'Planned '}
                    {pct(a.planned, 1)}
                    {'; actual '}
                    {a.actual}
                    {'%; variance '}
                    {pts(a.sv)}
                    {'; finish '}
                    {fmtD(a.pf)}
                    {'; '}
                    {a.assignee}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Btn size="sm" icon="Eye" onClick={() => onOpen(a.id)}>
                    Details
                  </Btn>
                  <Btn
                    size="sm"
                    v="orange"
                    icon="Wrench"
                    onClick={() =>
                      openCA({
                        source: 'Schedule',
                        related: a.id,
                        alert: `${a.name}: ${a.reasons[0]}`,
                        problem: a.reason || a.reasons[0],
                        priority: a.st === 'red' ? 'High' : 'Medium',
                      })
                    }
                  >
                    Corrective action
                  </Btn>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3 text-sm">
                <div>
                  <div className="font-semibold text-navy">Status reasons</div>
                  <ul className="list-disc pl-5">
                    {a.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-navy">Recorded delay cause</div>
                  <p>{a.reason || <span className="text-sub">Not yet recorded. Use Update progress to add it.</span>}</p>
                  {succ.length > 0 && (
                    <p className="text-xs text-sub mt-1">
                      {'Affects successors: '}
                      {succ.map((s) => s.id).join(', ')}
                    </p>
                  )}
                </div>
                <div>
                  <div className="font-semibold text-navy">Corrective actions</div>
                  {cas.length ? (
                    <ul>
                      {cas.map((c) => (
                        <li key={c.id}>
                          <RecLink
                            refObj={{
                              type: 'ca',
                              id: c.id,
                            }}
                          >
                            {c.id}
                          </RecLink>{' '}
                          {c.eff}
                          {' ('}
                          {c.progress}%)
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sub">None assigned.</p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
    </div>
  );
}
export const IMPORT_SAMPLE = [
  {
    id: 'T-10',
    wbs: '8.1',
    name: 'Temporary works dismantling',
    ps: '2027-01-11',
    pf: '2027-01-22',
    pred: 'A-027',
    who: 'Engr. P. Garcia',
  },
  {
    id: 'T-11',
    wbs: '8.2',
    name: 'Final structural inspection by engineer of record',
    ps: '2027-01-18',
    pf: '2027-01-19',
    pred: 'T-10',
    who: 'Engr. J. Villanueva',
  },
  {
    id: 'T-12',
    wbs: '8.3',
    name: 'Signage and wayfinding restoration',
    ps: '2027-01-12',
    pf: '2027-01-21',
    pred: 'A-021',
    who: 'Engr. P. Garcia',
  },
  {
    id: 'T-13',
    wbs: '8.4',
    name: 'Fire alarm system testing',
    ps: '2027-01-13',
    pf: '2027-01-15',
    pred: 'A-020',
    who: 'Engr. J. Villanueva',
  },
  {
    id: 'T-14',
    wbs: '8.5',
    name: 'Clean-up and demobilization',
    ps: '2027-01-25',
    pf: '2027-01-28',
    pred: 'T-99',
    who: 'Engr. P. Garcia',
  },
  {
    id: 'T-15',
    wbs: '8.6',
    name: 'Owner training on building systems',
    ps: '2027-01-27',
    pf: '2027-01-25',
    pred: '',
    who: 'Engr. C. Mendoza',
  },
];
export const PMS_FIELDS = [
  {
    v: 'id',
    l: 'Source ID',
  },
  {
    v: 'wbs',
    l: 'WBS code',
  },
  {
    v: 'name',
    l: 'Activity name',
  },
  {
    v: 'ps',
    l: 'Planned start',
  },
  {
    v: 'pf',
    l: 'Planned finish',
  },
  {
    v: 'pred',
    l: 'Predecessor',
  },
  {
    v: 'who',
    l: 'Assigned person',
  },
  {
    v: '',
    l: 'Do not import',
  },
];
export function ImportSchedule({ C }) {
  const { db, update, guard, toast, confirm, log, user, rd } = useApp();
  const [source, setSource] = useState('Microsoft Project export (XML)');
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState(null);
  const [heads, setHeads] = useState([]);
  const [map, setMap] = useState({});
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const guess = (h) => {
    const x = h.toLowerCase();
    if (/wbs/.test(x)) return 'wbs';
    if (/pred/.test(x)) return 'pred';
    if (/start/.test(x)) return 'ps';
    if (/finish|end/.test(x)) return 'pf';
    if (/name|task|activity|desc/.test(x)) return 'name';
    if (/resource|assign|responsible/.test(x)) return 'who';
    if (/^id$|unique|task id/.test(x)) return 'id';
    return '';
  };
  const loadSample = (fname) => {
    const hs = ['Unique ID', 'WBS', 'Task Name', 'Start', 'Finish', 'Predecessors', 'Resource Names'];
    setHeads(hs);
    setMap(Object.fromEntries(hs.map((h) => [h, guess(h)])));
    setRows(
      IMPORT_SAMPLE.map((r) => ({
        'Unique ID': r.id,
        WBS: r.wbs,
        'Task Name': r.name,
        Start: r.ps,
        Finish: r.pf,
        Predecessors: r.pred,
        'Resource Names': r.who,
      })),
    );
    setFile(fname || 'Norbert_lookahead_export.xml (sample)');
  };
  const onFile = (f) => {
    if (!f) return;
    setBusy(true);
    const done = () => setBusy(false);
    if (/\.csv$/i.test(f.name) && f.size < 5e5) {
      const rdr = new FileReader();
      rdr.onload = () => {
        const lines = String(rdr.result)
          .split(/\r?\n/)
          .filter((l) => l.trim());
        if (lines.length < 2) {
          toast('error', 'The CSV file needs a header row and at least one activity row.');
          done();
          return;
        }
        const split = (l) => l.split(',').map((s) => s.replace(/^"|"$/g, '').trim());
        const hs = split(lines[0]);
        setHeads(hs);
        setMap(Object.fromEntries(hs.map((h) => [h, guess(h)])));
        setRows(
          lines.slice(1, 201).map((l) => {
            const c = split(l);
            return Object.fromEntries(hs.map((h, i) => [h, c[i] || '']));
          }),
        );
        setFile(f.name);
        done();
        toast('success', `Read ${lines.length - 1} rows from ${f.name}. Check the field mapping.`);
      };
      rdr.onerror = () => {
        toast('error', 'The file could not be read. Try exporting it again as CSV.');
        done();
      };
      rdr.readAsText(f);
    } else {
      setTimeout(() => {
        loadSample(`${f.name} (prototype preview uses sample activities)`);
        done();
        toast(
          'info',
          'Prototype: Microsoft Project and Excel files are not parsed; sample activities are shown for the mapping preview.',
        );
      }, 500);
    }
  };
  const mapped = (rows || []).map((r) => {
    const o = {};
    Object.entries(map).forEach(([h, f]) => {
      if (f) o[f] = r[h];
    });
    return o;
  });
  const importedIds = new Set(mapped.map((r) => r.id).filter(Boolean));
  const checks = mapped.map((r) => {
    const errors = [],
      warns = [];
    if (!r.name) errors.push('Missing activity name');
    if (!validDate(r.ps)) errors.push('Planned start is not a valid YYYY-MM-DD date');
    if (!validDate(r.pf)) errors.push('Planned finish is not a valid YYYY-MM-DD date');
    if (validDate(r.ps) && validDate(r.pf) && r.pf < r.ps) errors.push('Finish is before start');
    if (r.pred && !C.actById[r.pred] && !importedIds.has(r.pred))
      warns.push(`Predecessor ${r.pred} not found; it will be left blank`);
    if (!r.who) warns.push('No assigned person; Project Engineer will be used');
    return {
      ...r,
      errors,
      warns,
    };
  });
  const valid = checks.filter((r) => !r.errors.length);
  const doImport = async () => {
    if (!guard('Schedule', 'c')) return;
    if (!valid.length) {
      toast('error', 'There are no valid rows to import. Fix the mapping or the source file.');
      return;
    }
    if (
      !(await confirm({
        title: 'Import activities?',
        message: `Import ${pl(valid.length, 'valid activity', 'valid activities')} into ${C.P.name}? ${checks.length - valid.length} row(s) with errors will be skipped.`,
        ok: 'Import activities',
      }))
    )
      return;
    const idMap = {};
    let list = [...db.activities];
    valid.forEach((r) => {
      const nid = nextId(list, 'A-');
      list.push({
        id: nid,
      });
      idMap[r.id || r.name] = nid;
    });
    update((d) => {
      valid.forEach((r) => {
        const pred = r.pred ? idMap[r.pred] || (C.actById[r.pred] ? r.pred : '') : '';
        d.activities.push({
          id: idMap[r.id || r.name],
          pid: C.P.id,
          wbs: r.wbs || '9.1',
          name: r.name,
          desc: `Imported from ${file}.`,
          parent: 'Imported activities',
          assignee: r.who || PEOPLE.pe,
          ps: r.ps,
          pf: r.pf,
          as: '',
          af: '',
          actual: 0,
          pred,
          dep: 'FS',
          ms: false,
            reason: '',
          ca: '',
          by: user.name,
          at: rd,
        });
      });
      convertLegacyActivities(d, C.P.id, valid.map((r) => idMap[r.id || r.name]));
      syncPlannedDates(d, C.P.id);
    });
    log('Schedule imported', 'Schedule', file, '\u2014', `${valid.length} activities`);
    toast('success', `Imported ${pl(valid.length, 'activity', 'activities')}. Review them in the activity table.`);
    setRows(null);
    setFile(null);
  };
  return (
    <div className="space-y-4">
      <Notice tone="blue" icon="Info">
        <NotYet note="Microsoft Project and Excel files are not read yet; only CSV import works." /> Prototype import. CSV files are read in the browser; Microsoft Project and Excel files are simulated with sample
        activities to demonstrate mapping and validation. Do not upload files with confidential information.
      </Notice>
      <Card title="1. Choose source and file" icon="Upload">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <Select
            label="Source format"
            value={source}
            onChange={setSource}
            options={['Microsoft Project export (XML)', 'CSV file', 'Excel-style activity table']}
          />
          <div className="md:col-span-2">
            <div
              className={`border-2 border-dashed rounded-xl p-5 text-center ${busy ? 'border-brand bg-sky2' : 'border-line'}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                onFile(e.dataTransfer.files[0]);
              }}
            >
              <Icon n="Upload" s={28} className="mx-auto text-brand" />
              <p className="text-sm mt-1">{busy ? 'Reading file\u2026' : 'Drag a file here or choose one'}</p>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,.xml,.mpp,.xlsx,.xls"
                className="sr-only"
                id="sched-import"
                onChange={(e) => onFile(e.target.files[0])}
              />
              <div className="flex justify-center gap-2 mt-2">
                <label
                  htmlFor="sched-import"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-semibold cursor-pointer hover:bg-pg"
                >
                  <Icon n="FolderOpen" s={16} />
                  Choose file
                </label>
                <Btn size="sm" icon="FileText" onClick={() => loadSample()}>
                  Use sample export
                </Btn>
              </div>
            </div>
          </div>
        </div>
      </Card>
      {rows && (
        <>
          <Card title="2. Field-mapping preview" icon="Link" desc={`Source: ${file}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {heads.map((h) => (
                <Select
                  key={h}
                  label={`Source column: ${h}`}
                  value={map[h] || ''}
                  onChange={(v) =>
                    setMap((m) => ({
                      ...m,
                      [h]: v,
                    }))
                  }
                  options={PMS_FIELDS}
                  placeholder={void 0}
                />
              ))}
            </div>
          </Card>
          <Card title="3. Validation summary" icon="ClipboardCheck">
            <div className="flex flex-wrap gap-2 mb-3">
              <StatusBadge st="green" label={`${valid.length} valid`} />
              <StatusBadge
                st="yellow"
                label={`${checks.filter((r) => r.warns.length && !r.errors.length).length} with warnings`}
              />
              <StatusBadge st="red" label={`${checks.filter((r) => r.errors.length).length} with errors (skipped)`} />
            </div>
            <Table
              rows={checks.map((r, i) => ({
                ...r,
                _k: i,
              }))}
              rowKey="_k"
              cols={[
                {
                  k: 'id',
                  label: 'Source ID',
                },
                {
                  k: 'wbs',
                  label: 'WBS',
                },
                {
                  k: 'name',
                  label: 'Activity',
                  tdCls: 'min-w-[200px]',
                },
                {
                  k: 'ps',
                  label: 'Start',
                },
                {
                  k: 'pf',
                  label: 'Finish',
                },
                {
                  k: 'pred',
                  label: 'Pred.',
                },
                {
                  k: 'chk',
                  label: 'Result',
                  nosort: true,
                  tdCls: 'min-w-[220px]',
                  render: (r) =>
                    r.errors.length ? (
                      <span className="text-red-700 text-xs flex gap-1">
                        <Icon n="CircleX" s={14} />
                        {r.errors.join('; ')}
                      </span>
                    ) : r.warns.length ? (
                      <span className="text-amber-800 text-xs flex gap-1">
                        <Icon n="TriangleAlert" s={14} />
                        {r.warns.join('; ')}
                      </span>
                    ) : (
                      <span className="text-green-700 text-xs flex gap-1">
                        <Icon n="CircleCheck" s={14} />
                        Ready to import
                      </span>
                    ),
                },
              ]}
            />
            <div className="flex justify-end gap-2 mt-3">
              <Btn
                onClick={() => {
                  setRows(null);
                  setFile(null);
                }}
              >
                Cancel import
              </Btn>
              <Btn v="primary" icon="Download" onClick={doImport}>
                {'Import '}
                {pl(valid.length, 'activity', 'activities')}
              </Btn>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
