/* PMS — Project Monitoring System. Dashboard page and shared record-link helpers. */
import { useState } from 'react';
import * as RC from 'recharts';
import {
  CA_STATUS,
  COST_CATS,
  MON,
  PRIORITIES,
  RANK,
  ST,
  STAGES,
  addDays,
  clamp,
  diff,
  fmtD,
  fmtDT,
  joinList,
  num,
  pct,
  peso,
  pesoM,
  pesoSigned,
  pts,
  sum,
  validDate,
} from '../lib/core';
import { plannedPct, sCurve } from '../lib/engine';
import {
  Btn,
  CAT_COLORS,
  CHART_COLORS,
  Card,
  ChartBox,
  Chip,
  Empty,
  Icon,
  KPI,
  Modal,
  PageHead,
  ProgressBar,
  SitePhoto,
  StatusBadge,
  Table,
  caSt,
  prioSt,
  tickStyle,
  tipStyle,
  useApp,
} from '../components/ui';

export function progressAt(acts, t, rd) {
  const work = acts.filter((a) => !a.ms && validDate(a.ps) && validDate(a.pf));
  const W = sum(work, (a) => Math.max(1, diff(a.ps, a.pf) + 1)) || 1;
  const planned = sum(work, (a) => plannedPct(a, t) * Math.max(1, diff(a.ps, a.pf) + 1)) / W;
  const actual =
    sum(work, (a) => {
      const w = Math.max(1, diff(a.ps, a.pf) + 1);
      if (!validDate(a.as) || a.as > t) return 0;
      if (validDate(a.af) && a.af <= t) return 100 * w;
      const end = validDate(a.af) ? a.af : rd;
      return num(a.actual) * clamp(diff(a.as, t) / Math.max(1, diff(a.as, end)), 0, 1) * w;
    }) / W;
  return {
    planned: +planned.toFixed(1),
    actual: +actual.toFixed(1),
  };
}
export function monthlyCost(C) {
  const m = {};
  C.costs.forEach((c) =>
    (c.history || []).forEach((h) => {
      if (!['Actual cost', 'Invoice (converted from PO)', 'Delay cost'].includes(h.type) || h.date > C.rd) return;
      const k = h.date.slice(0, 7);
      m[k] = (m[k] || 0) + num(h.amount);
    }),
  );
  let cum = 0;
  return Object.keys(m)
    .sort()
    .map((k) => {
      cum += m[k];
      return {
        month: `${MON[+k.slice(5) - 1]} ${k.slice(2, 4)}`,
        amount: m[k],
        cumulative: cum,
      };
    });
}
export function byCategory(C) {
  return COST_CATS.map((cat) => {
    const cs = C.costs.filter((c) => c.category === cat);
    return {
      cat,
      short: cat.split(' ')[0],
      budget: sum(cs, 'revised'),
      actual: sum(cs, 'actual'),
      committed: sum(cs, 'committed'),
      forecast: sum(cs, 'forecast'),
    };
  }).filter((x) => x.budget || x.actual || x.committed);
}
export const REF_PAGE = {
  act: 'schedule',
  proc: 'procurement',
  cost: 'cost',
  risk: 'risks',
  ca: 'actions',
  doc: 'documents',
};
export function RecLink({ refObj, children }) {
  const { openRec } = useApp();
  return (
    <button
      type="button"
      className="text-brand font-semibold hover:underline text-left"
      onClick={(e) => {
        e.stopPropagation();
        openRec(refObj);
      }}
    >
      {children}
    </button>
  );
}
export function recordName(C, id) {
  if (!id) return '\u2014';
  const a = C.actById[id];
  if (a) return `${a.id} ${a.name}`;
  const p = C.procById[id];
  if (p) return `${p.id} ${p.item}`;
  const c = C.costById[id];
  if (c) return `${c.code} ${c.desc}`;
  const r = C.risks.find((x) => x.id === id);
  if (r) return `${r.id} ${r.title}`;
  return id;
}
export function refOf(C, id) {
  if (C.actById[id])
    return {
      type: 'act',
      id,
    };
  if (C.procById[id])
    return {
      type: 'proc',
      id,
    };
  if (C.costById[id])
    return {
      type: 'cost',
      id,
    };
  if (C.risks.find((x) => x.id === id))
    return {
      type: 'risk',
      id,
    };
  if (C.actions.find((x) => x.id === id))
    return {
      type: 'ca',
      id,
    };
  return null;
}
export function Dashboard() {
  const { C, nav, openRec, openCA, db, user, can, update, log, toast, rd } = useApp();
  const [drill, setDrill] = useState(null);
  if (!C) return null;
  const { T, P } = C;
  const openActs = C.actions.filter((a) => !['Completed', 'Cancelled'].includes(a.eff));
  const overdue = openActs.filter((a) => a.eff === 'Overdue');
  const critIssues = C.risks.filter(
    (r) => ['Open', 'In Progress'].includes(r.status) && ['Critical', 'High'].includes(r.priority),
  );
  const pendingReq = C.procs.filter((p) => !p.closed && p.stage <= 4);
  const late = C.procActive.filter((p) => p.st === 'red');
  const attn = C.acts.filter((a) => !a.closed && ['red', 'yellow'].includes(a.st));
  const curve = sCurve(C.acts, P, rd);
  const weeks = [...Array(10)].map((_, i) => {
    const t = addDays(rd, -7 * (9 - i));
    return {
      label: fmtD(t).slice(0, 6),
      ...progressAt(C.acts, t, rd),
    };
  });
  const monthly = monthlyCost(C);
  const cats = byCategory(C);
  const schedDist = [
    ['green', 'On Track'],
    ['yellow', 'At Risk'],
    ['red', 'Delayed'],
    ['gray', 'Not Started'],
  ]
    .map(([k, l]) => ({
      name: l,
      value: C.schedCounts[k] || 0,
      color: ST[k].dot,
    }))
    .concat([
      {
        name: 'Completed',
        value: C.schedCounts.done,
        color: '#0B3A6E',
      },
    ])
    .filter((x) => x.value);
  const procDist = [
    {
      name: 'On Schedule',
      value: C.procActive.filter((p) => p.st === 'green').length,
      color: ST.green.dot,
    },
    {
      name: 'Delivery Risk',
      value: C.procActive.filter((p) => p.st === 'yellow').length,
      color: ST.yellow.dot,
    },
    {
      name: 'Late or Critical',
      value: late.length,
      color: ST.red.dot,
    },
    {
      name: 'Closed',
      value: C.procs.filter((p) => p.closed).length,
      color: '#0B3A6E',
    },
  ];
  const riskDist = PRIORITIES.map((pr2) => ({
    name: pr2,
    Risk: C.risks.filter((r) => r.priority === pr2 && r.type === 'Risk' && !['Resolved', 'Closed'].includes(r.status)).length,
    Issue: C.risks.filter((r) => r.priority === pr2 && r.type === 'Issue' && !['Resolved', 'Closed'].includes(r.status)).length,
  }));
  const caDist = CA_STATUS.map((s) => ({
    name: s,
    value: C.actions.filter((a) => a.eff === s).length,
    color: ST[caSt(s)].dot,
  }));
  const upcomingMat = C.procs
    .filter((p) => !p.closed && diff(rd, p.required) <= 30)
    .sort((a, b) => (a.required < b.required ? -1 : 1));
  const upcomingMs = C.milestones.filter((m) => num(m.actual) < 100).slice(0, 5);
  const budgetWarn = C.costs.filter((c) => ['red', 'yellow'].includes(c.st)).sort((a, b) => b.ratio - a.ratio);
  const recent = db.audit
    .filter((a) => !a.pid || a.pid === P.id)
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 6);
  const photos = C.documents
    .filter((d) => d.category === 'Progress photographs')
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 4);
  const recentDocs = [...C.documents].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);
  const mine = openActs.filter((a) => a.assignee === user.name);
  const approvals = [
    ...C.procs
      .filter((p) => p.awaitingApproval)
      .map((p) => ({
        key: p.id,
        kind: 'Purchase order',
        text: `${p.item} (${p.supplier || 'supplier to confirm'})`,
        ref: {
          type: 'proc',
          id: p.id,
        },
      })),
    ...C.delayCosts
      .filter((d) => d.status === 'Pending')
      .map((d) => ({
        key: d.id,
        kind: 'Delay cost',
        text: `${d.id}: ${peso(d.amount)} for ${d.act}`,
        ref: {
          type: 'cost',
          id: d.costId,
        },
      })),
    ...C.actions
      .filter((a) => a.eff === 'For Review')
      .map((a) => ({
        key: a.id,
        kind: 'Corrective action',
        text: `${a.id}: ${a.action}`,
        ref: {
          type: 'ca',
          id: a.id,
        },
      })),
    ...C.documents
      .filter((d) => d.approval === 'Pending')
      .map((d) => ({
        key: d.id,
        kind: 'Document',
        text: d.name,
        ref: {
          type: 'doc',
          id: d.id,
        },
      })),
    ...(!P.baseline
      ? [
          {
            key: 'bl',
            kind: 'Schedule baseline',
            text: 'Schedule baseline not yet approved',
            ref: null,
          },
        ]
      : []),
  ];
  const drills = {
    overall: {
      title: 'Records causing the overall status',
      rows: [
        ...C.acts
          .filter((a) => !a.closed && a.st === C.overallSt)
          .map((a) => ({
            id: a.id,
            name: a.name,
            st: a.st,
            label: a.label,
            why: a.reasons[0],
            module: 'Schedule',
            ref: {
              type: 'act',
              id: a.id,
            },
          })),
        ...C.costs
          .filter((c) => c.st === C.overallSt)
          .map((c) => ({
            id: c.code,
            name: c.desc,
            st: c.st,
            label: c.label,
            why: `Forecast ${peso(c.forecast)} vs budget ${peso(c.revised)}`,
            module: 'Cost',
            ref: {
              type: 'cost',
              id: c.id,
            },
          })),
        ...C.procActive
          .filter((p) => p.st === C.overallSt)
          .map((p) => ({
            id: p.id,
            name: p.item,
            st: p.st,
            label: p.label,
            why: p.reasons[0],
            module: 'Procurement',
            ref: {
              type: 'proc',
              id: p.id,
            },
          })),
      ],
    },
    schedule: {
      title: 'Activities requiring attention',
      rows: attn.map((a) => ({
        id: a.id,
        name: a.name,
        st: a.st,
        label: a.label,
        why: a.reasons[0],
        module: 'Schedule',
        ref: {
          type: 'act',
          id: a.id,
        },
      })),
    },
    cost: {
      title: 'Cost items with budget warnings',
      rows: budgetWarn.map((c) => ({
        id: c.code,
        name: c.desc,
        st: c.st,
        label: c.label,
        why: `Forecast ${peso(c.forecast)}; variance ${peso(c.variance)}`,
        module: 'Cost',
        ref: {
          type: 'cost',
          id: c.id,
        },
      })),
    },
    requests: {
      title: 'Pending material requests',
      rows: pendingReq.map((p) => ({
        id: p.id,
        name: p.item,
        st: p.st,
        label: p.label,
        why: `${STAGES[p.stage]}; required ${fmtD(p.required)}`,
        module: 'Procurement',
        ref: {
          type: 'proc',
          id: p.id,
        },
      })),
    },
    late: {
      title: 'Late and critical deliveries',
      rows: late.map((p) => ({
        id: p.id,
        name: p.item,
        st: p.st,
        label: p.label,
        why: p.reasons[0],
        module: 'Procurement',
        ref: {
          type: 'proc',
          id: p.id,
        },
      })),
    },
    issues: {
      title: 'Open critical and high-priority risks and issues',
      rows: critIssues.map((r) => ({
        id: r.id,
        name: r.title,
        st: prioSt(r.priority),
        label: r.priority,
        why: `${r.type}; owner ${r.owner}`,
        module: 'Risks and Issues',
        ref: {
          type: 'risk',
          id: r.id,
        },
      })),
    },
    actions: {
      title: 'Open corrective actions',
      rows: openActs.map((a) => ({
        id: a.id,
        name: a.action,
        st: caSt(a.eff),
        label: a.eff,
        why: `${a.assignee}; due ${fmtD(a.due)}`,
        module: 'Corrective Actions',
        ref: {
          type: 'ca',
          id: a.id,
        },
      })),
    },
  };
  const quick = [
    [
      'Update Progress',
      'Activity',
      () =>
        nav('schedule', {
          action: 'progress',
        }),
    ],
    [
      'Add Activity',
      'Plus',
      () =>
        nav('schedule', {
          action: 'add',
        }),
    ],
    [
      'Record Cost',
      'PhilippinePeso',
      () =>
        nav('cost', {
          action: 'record',
        }),
    ],
    [
      'Create Material Request',
      'ClipboardList',
      () =>
        nav('procurement', {
          action: 'request',
        }),
    ],
    [
      'Add Purchase Order',
      'ReceiptText',
      () =>
        nav('procurement', {
          action: 'po',
        }),
    ],
    [
      'Record Delivery',
      'Truck',
      () =>
        nav('procurement', {
          action: 'delivery',
        }),
    ],
    [
      'Report Issue',
      'Flag',
      () =>
        nav('risks', {
          action: 'add',
        }),
    ],
    ['Assign Corrective Action', 'Wrench', () => openCA({})],
    [
      'Upload Document',
      'Upload',
      () =>
        nav('documents', {
          action: 'upload',
        }),
    ],
    ['Generate Report', 'Printer', () => nav('reports')],
  ];
  return (
    <div className="space-y-4">
      <PageHead
        icon="LayoutDashboard"
        title="Project dashboard"
        desc={`${P.name} \u2014 status as of ${fmtD(rd)}. Select any card to see the records behind it.`}
      />
      {/* One status panel: replaces the old red banner, the Overall Project Status card and the two progress cards. */}
      <section aria-label="Overall project status" className="bg-white rounded-xl shadow-card p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-start gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Icon n="Activity" s={18} className="text-navy" />
              Overall Project Status
            </div>
            <div className="mt-2 flex items-center gap-2" style={{ color: ST[C.overallSt].fg }}>
              <Icon n={ST[C.overallSt].icon} s={28} className="shrink-0" />
              <span className="font-cond text-[32px] sm:text-[36px] leading-none font-bold">{C.overallLabel}</span>
            </div>
            <p className="mt-2 text-sm sm:text-base leading-6 text-slate-700 max-w-[75ch]">
              {(() => {
                const t = (C.overallText.split(' — ')[1] || C.overallText).trim();
                return t.charAt(0).toUpperCase() + t.slice(1);
              })()}
            </p>
            <div className="mt-3 flex flex-wrap gap-2" aria-label="Status by module">
              {[
                ['Schedule', C.schedSt, C.schedSt === 'red' ? 'Delayed' : C.schedSt === 'yellow' ? 'At Risk' : 'On Track'],
                ['Cost', C.costSt, C.costSt === 'red' ? 'Over Budget' : C.costSt === 'yellow' ? 'Budget Warning' : 'Within Budget'],
                ['Procurement', C.procSt, C.procSt === 'red' ? 'Late or Critical' : C.procSt === 'yellow' ? 'Delivery Risk' : 'On Schedule'],
              ].map(([m, st, l]) => (
                <span key={m} className="inline-flex items-center gap-1.5 text-sm text-slate-600">
                  {m}
                  <StatusBadge st={st} label={l} />
                </span>
              ))}
            </div>
          </div>
          <Btn v="secondary" icon="Eye" onClick={() => setDrill('overall')} className="w-full lg:w-auto shrink-0">
            View causing records
          </Btn>
        </div>
        {/* Progress: actual (status colour) with planned (brand blue) directly underneath for comparison. */}
        <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
          {[
            ['Actual progress', C.actualProg, ST[C.schedSt].dot, ST[C.schedSt].fg],
            ['Planned progress', C.plannedProg, '#1769AA', '#1769AA'],
          ].map(([l, v, bar, txt]) => (
            <div key={l}>
              <div className="flex items-baseline justify-between gap-3 mb-1.5">
                <span className="text-sm font-semibold text-slate-700">{l}</span>
                <span className="font-cond text-xl font-bold leading-none tabular-nums" style={{ color: txt }}>
                  {pct(v, 1)}
                </span>
              </div>
              <div className="[&_.h-2]:h-3">
                <ProgressBar value={v} color={bar} label={`${l} ${pct(v, 1)}`} />
              </div>
            </div>
          ))}
        </div>
      </section>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KPI
          icon={C.sv < 0 ? 'TrendingDown' : 'TrendingUp'}
          label="Schedule Variance"
          value={pts(C.sv)}
          sub={`${C.schedCounts.red || 0} delayed, ${C.schedCounts.yellow || 0} at risk`}
          s={{
            st: C.schedSt,
            label: C.schedSt === 'red' ? 'Delayed' : C.schedSt === 'yellow' ? 'At Risk' : 'On Track',
          }}
          onClick={() => setDrill('schedule')}
        />
        <KPI
          icon="WalletCards"
          label="Approved Budget (revised)"
          value={peso(T.revised)}
          sub={`Original ${pesoM(T.original)}; changes ${pesoSigned(T.changes)}`}
        />
        <KPI icon="PhilippinePeso" label="Actual Cost" value={peso(T.actual)} sub={`${pct(T.usedPct, 1)} of budget used`} />
        <KPI
          icon="ReceiptText"
          label="Committed Cost"
          value={peso(T.committed)}
          sub="Open POs and contract balances"
          tone="orange"
        />
        <KPI
          icon="Calculator"
          label="Forecast at Completion"
          value={peso(T.forecast)}
          sub={`${pct(T.ratio * 100, 1)} of revised budget`}
          s={{
            st: T.st,
            label: T.label,
          }}
          onClick={() => setDrill('cost')}
        />
        <KPI
          icon="BarChart3"
          label="Cost Variance"
          value={pesoSigned(T.variance)}
          sub={`${C.costs.filter((c) => c.st === 'red').length} cost items over budget`}
          s={{
            st: C.costSt,
            label: C.costSt === 'red' ? 'Over Budget' : C.costSt === 'yellow' ? 'Budget Warning' : 'Within Budget',
          }}
          onClick={() => setDrill('cost')}
        />
        <KPI
          icon="ClipboardList"
          label="Pending Material Requests"
          value={pendingReq.length}
          sub="Not yet on purchase order"
          tone="orange"
          onClick={() => setDrill('requests')}
        />
        <KPI
          icon="Truck"
          label="Late Deliveries"
          value={late.length}
          sub="Late, critical or rejected"
          s={
            late.length
              ? {
                  st: 'red',
                  label: 'Late',
                }
              : {
                  st: 'green',
                  label: 'On Schedule',
                }
          }
          onClick={() => setDrill('late')}
        />
        <KPI
          icon="Flag"
          label="Critical Issues"
          value={critIssues.length}
          sub="Open, high or critical priority"
          s={
            critIssues.length
              ? {
                  st: 'red',
                  label: 'Critical',
                }
              : {
                  st: 'green',
                  label: 'On Track',
                }
          }
          onClick={() => setDrill('issues')}
        />
        <KPI
          icon="Wrench"
          label="Open Corrective Actions"
          value={openActs.length}
          sub={`${overdue.length} overdue`}
          s={
            overdue.length
              ? {
                  st: 'red',
                  label: `${overdue.length} Overdue`,
                }
              : void 0
          }
          onClick={() => setDrill('actions')}
        />
        <KPI
          icon="Milestone"
          label="Next Milestone"
          value={C.nextMs ? fmtD(C.nextMs.pf) : 'None'}
          sub={C.nextMs ? C.nextMs.name : 'All milestones achieved'}
          s={
            C.nextMs
              ? {
                  st: C.nextMs.st,
                  label: C.nextMs.label,
                }
              : void 0
          }
          onClick={
            C.nextMs
              ? () =>
                  openRec({
                    type: 'act',
                    id: C.nextMs.id,
                  })
              : void 0
          }
        />
      </div>
      <Card title="Quick actions" icon="Plus" bodyClass="p-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {quick.map(([l, i, f]) => (
            <Btn key={l} icon={i} onClick={f} className="justify-start">
              {l}
            </Btn>
          ))}
        </div>
      </Card>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card
          title="Priority alerts"
          icon="Bell"
          className="xl:col-span-2"
          desc="Automatic cross-module warnings from schedule, cost and procurement"
        >
          {C.warnings.length === 0 ? (
            <Empty
              icon="CircleCheck"
              title="No priority alerts"
              text="All linked schedule, cost and procurement records are within limits."
            />
          ) : (
            <ul className="space-y-2">
              {C.warnings.slice(0, 7).map((w) => (
                <li
                  key={w.key}
                  className="rounded-lg border p-3"
                  style={{
                    borderColor: ST[w.st].bd,
                    background: '#FFFBFB',
                  }}
                >
                  <div className="flex flex-wrap items-start gap-2 justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusBadge
                          st={w.st}
                          label={w.module === 'Cost' ? 'Over Budget' : w.module === 'Procurement' ? 'Critical' : 'Delayed'}
                        />
                        <Chip>{w.module}</Chip>
                      </div>
                      <div className="font-semibold text-ink mt-1">{w.title}</div>
                      <div className="text-xs text-sub mt-0.5">{w.detail}</div>
                      <div className="text-sm mt-1">
                        <span className="font-semibold text-navy">Recommended action:</span> {w.recommend}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Btn size="sm" icon="Eye" onClick={() => openRec(w.ref)}>
                        Open record
                      </Btn>
                      <Btn
                        size="sm"
                        v="orange"
                        icon="Wrench"
                        onClick={() =>
                          openCA({
                            source: w.module,
                            related: w.ref.id,
                            alert: w.title,
                            problem: w.detail,
                            action: w.recommend,
                            priority: 'High',
                          })
                        }
                      >
                        Create corrective action
                      </Btn>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Pending approvals" icon="ShieldCheck">
          {approvals.length === 0 ? (
            <Empty icon="CircleCheck" title="Nothing awaiting approval" />
          ) : (
            <ul className="divide-y divide-line">
              {approvals.map((a) => (
                <li key={a.key} className="py-2 flex items-start gap-2">
                  <Icon n="Clock" s={16} className="text-amber-600 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-sub">{a.kind}</div>
                    <div className="text-sm">{a.text}</div>
                  </div>
                  {a.ref ? (
                    <Btn size="sm" onClick={() => openRec(a.ref)}>
                      Review
                    </Btn>
                  ) : (
                    <Btn size="sm" onClick={() => nav('schedule')}>
                      Review
                    </Btn>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartBox
          title="Planned versus actual progress"
          icon="ChartNoAxesCombined"
          desc="Cumulative duration-weighted progress (S-curve)"
          summary={`Planned ${pct(C.plannedProg, 1)} versus actual ${pct(C.actualProg, 1)} at the reporting date.`}
          render={() => (
            <RC.ResponsiveContainer>
              <RC.LineChart
                data={curve}
                margin={{
                  top: 8,
                  right: 12,
                  left: -12,
                  bottom: 0,
                }}
              >
                <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                <RC.XAxis dataKey="label" tick={tickStyle} />
                <RC.YAxis domain={[0, 100]} tick={tickStyle} unit="%" />
                <RC.Tooltip {...tipStyle} formatter={(v) => (v == null ? '\u2014' : `${v}%`)} />
                <RC.Legend
                  wrapperStyle={{
                    fontSize: 12,
                  }}
                />
                <RC.Line
                  type="monotone"
                  dataKey="planned"
                  name="Planned"
                  stroke={CHART_COLORS.planned}
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={false}
                />
                <RC.Line
                  type="monotone"
                  dataKey="actual"
                  name="Actual"
                  stroke={CHART_COLORS.actual}
                  strokeWidth={2.5}
                  dot={{
                    r: 3,
                  }}
                  connectNulls={false}
                />
              </RC.LineChart>
            </RC.ResponsiveContainer>
          )}
        />
        <ChartBox
          title="Schedule status distribution"
          icon="GanttChartSquare"
          summary={schedDist.map((d) => `${d.name}: ${d.value}`).join('; ')}
          render={() => (
            <RC.ResponsiveContainer>
              <RC.PieChart>
                <RC.Pie
                  data={schedDist}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="48%"
                  outerRadius="78%"
                  paddingAngle={2}
                  label={({ name, value }) => `${name} ${value}`}
                  labelLine={false}
                  fontSize={11}
                >
                  {schedDist.map((d) => (
                    <RC.Cell key={d.name} fill={d.color} />
                  ))}
                </RC.Pie>
                <RC.Tooltip {...tipStyle} />
                <RC.Legend
                  wrapperStyle={{
                    fontSize: 12,
                  }}
                />
              </RC.PieChart>
            </RC.ResponsiveContainer>
          )}
        />
        <ChartBox
          title="Budget, actual and committed cost"
          icon="WalletCards"
          desc="By cost category"
          summary={`Revised budget ${peso(T.revised)}, actual ${peso(T.actual)}, committed ${peso(T.committed)}.`}
          height={290}
          render={() => (
            <RC.ResponsiveContainer>
              <RC.BarChart
                data={cats}
                margin={{
                  top: 8,
                  right: 8,
                  left: 4,
                  bottom: 0,
                }}
              >
                <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                <RC.XAxis dataKey="short" tick={tickStyle} interval={0} angle={-25} textAnchor="end" height={50} />
                <RC.YAxis tick={tickStyle} tickFormatter={pesoM} width={60} />
                <RC.Tooltip
                  {...tipStyle}
                  formatter={(v) => peso(v)}
                  labelFormatter={(l, p) => (p && p[0] ? p[0].payload.cat : l)}
                />
                <RC.Legend
                  wrapperStyle={{
                    fontSize: 12,
                  }}
                />
                <RC.Bar dataKey="budget" name="Revised budget" fill="#CBD5E1" />
                <RC.Bar dataKey="actual" name="Actual" fill={CHART_COLORS.actual} />
                <RC.Bar dataKey="committed" name="Committed" fill={CHART_COLORS.orange} />
              </RC.BarChart>
            </RC.ResponsiveContainer>
          )}
        />
        <ChartBox
          title="Cost breakdown by category"
          icon="PhilippinePeso"
          desc="Share of actual cost to date"
          height={290}
          summary={cats
            .filter((c) => c.actual)
            .map((c) => `${c.cat} ${pesoM(c.actual)}`)
            .join('; ')}
          render={() => (
            <RC.ResponsiveContainer>
              <RC.PieChart>
                <RC.Pie data={cats.filter((c) => c.actual > 0)} dataKey="actual" nameKey="cat" outerRadius="75%" paddingAngle={1}>
                  {cats
                    .filter((c) => c.actual > 0)
                    .map((c, i) => (
                      <RC.Cell key={c.cat} fill={CAT_COLORS[i % CAT_COLORS.length]} />
                    ))}
                </RC.Pie>
                <RC.Tooltip {...tipStyle} formatter={(v) => peso(v)} />
                <RC.Legend
                  wrapperStyle={{
                    fontSize: 11,
                  }}
                  layout="vertical"
                  align="right"
                  verticalAlign="middle"
                />
              </RC.PieChart>
            </RC.ResponsiveContainer>
          )}
        />
        <ChartBox
          title="Procurement status"
          icon="Package"
          summary={procDist.map((d) => `${d.name}: ${d.value}`).join('; ')}
          render={() => (
            <RC.ResponsiveContainer>
              <RC.BarChart
                data={procDist}
                layout="vertical"
                margin={{
                  top: 8,
                  right: 16,
                  left: 30,
                  bottom: 0,
                }}
              >
                <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                <RC.XAxis type="number" allowDecimals={false} tick={tickStyle} />
                <RC.YAxis type="category" dataKey="name" tick={tickStyle} width={90} />
                <RC.Tooltip {...tipStyle} />
                <RC.Bar dataKey="value" name="Items">
                  {procDist.map((d) => (
                    <RC.Cell key={d.name} fill={d.color} />
                  ))}
                </RC.Bar>
              </RC.BarChart>
            </RC.ResponsiveContainer>
          )}
        />
        <ChartBox
          title="Monthly cost and cumulative cash flow"
          icon="TrendingUp"
          summary={`${monthly.length} months of recorded actual cost.`}
          render={() => (
            <RC.ResponsiveContainer>
              <RC.ComposedChart
                data={monthly}
                margin={{
                  top: 8,
                  right: 8,
                  left: 4,
                  bottom: 0,
                }}
              >
                <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                <RC.XAxis dataKey="month" tick={tickStyle} />
                <RC.YAxis yAxisId="l" tick={tickStyle} tickFormatter={pesoM} width={60} />
                <RC.YAxis yAxisId="r" orientation="right" tick={tickStyle} tickFormatter={pesoM} width={60} />
                <RC.Tooltip {...tipStyle} formatter={(v) => peso(v)} />
                <RC.Legend
                  wrapperStyle={{
                    fontSize: 12,
                  }}
                />
                <RC.Bar yAxisId="l" dataKey="amount" name="Monthly actual cost" fill={CHART_COLORS.blue} />
                <RC.Line
                  yAxisId="r"
                  dataKey="cumulative"
                  name="Cumulative"
                  stroke={CHART_COLORS.orange}
                  strokeWidth={2.5}
                  dot={false}
                />
              </RC.ComposedChart>
            </RC.ResponsiveContainer>
          )}
        />
        <ChartBox
          title="Progress trend (last 10 weeks)"
          icon="Activity"
          summary={`Actual progress moved from ${pct(weeks[0].actual, 1)} to ${pct(weeks[9].actual, 1)}.`}
          render={() => (
            <RC.ResponsiveContainer>
              <RC.AreaChart
                data={weeks}
                margin={{
                  top: 8,
                  right: 12,
                  left: -12,
                  bottom: 0,
                }}
              >
                <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                <RC.XAxis dataKey="label" tick={tickStyle} />
                <RC.YAxis tick={tickStyle} unit="%" domain={['auto', 'auto']} />
                <RC.Tooltip {...tipStyle} formatter={(v) => `${v}%`} />
                <RC.Legend
                  wrapperStyle={{
                    fontSize: 12,
                  }}
                />
                <RC.Area dataKey="planned" name="Planned" stroke={CHART_COLORS.planned} fill="#E2E8F0" strokeDasharray="6 4" />
                <RC.Area dataKey="actual" name="Actual" stroke={CHART_COLORS.actual} fill="#EAF4FC" strokeWidth={2} />
              </RC.AreaChart>
            </RC.ResponsiveContainer>
          )}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ChartBox
            title="Risks and issues"
            icon="Flag"
            height={220}
            summary="Open records by priority"
            render={() => (
              <RC.ResponsiveContainer>
                <RC.BarChart
                  data={riskDist}
                  margin={{
                    top: 8,
                    right: 4,
                    left: -24,
                    bottom: 0,
                  }}
                >
                  <RC.XAxis dataKey="name" tick={tickStyle} />
                  <RC.YAxis allowDecimals={false} tick={tickStyle} />
                  <RC.Tooltip {...tipStyle} />
                  <RC.Legend
                    wrapperStyle={{
                      fontSize: 11,
                    }}
                  />
                  <RC.Bar dataKey="Issue" stackId="a" fill={CHART_COLORS.red} />
                  <RC.Bar dataKey="Risk" stackId="a" fill={CHART_COLORS.yellow} />
                </RC.BarChart>
              </RC.ResponsiveContainer>
            )}
          />
          <ChartBox
            title="Corrective actions"
            icon="Wrench"
            height={220}
            summary={caDist
              .filter((d) => d.value)
              .map((d) => `${d.name} ${d.value}`)
              .join('; ')}
            render={() => (
              <RC.ResponsiveContainer>
                <RC.BarChart
                  data={caDist.filter((d) => d.value)}
                  margin={{
                    top: 8,
                    right: 4,
                    left: -24,
                    bottom: 0,
                  }}
                >
                  <RC.XAxis
                    dataKey="name"
                    tick={{
                      ...tickStyle,
                      fontSize: 10,
                    }}
                    interval={0}
                  />
                  <RC.YAxis allowDecimals={false} tick={tickStyle} />
                  <RC.Tooltip {...tipStyle} />
                  <RC.Bar dataKey="value" name="Actions">
                    {caDist
                      .filter((d) => d.value)
                      .map((d) => (
                        <RC.Cell key={d.name} fill={d.color} />
                      ))}
                  </RC.Bar>
                </RC.BarChart>
              </RC.ResponsiveContainer>
            )}
          />
        </div>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card
          title="Activities requiring attention"
          icon="TriangleAlert"
          actions={
            <Btn
              size="sm"
              onClick={() =>
                nav('schedule', {
                  tab: 'delayed',
                })
              }
            >
              Open delayed view
            </Btn>
          }
        >
          <Table
            caption="Activities requiring attention"
            rows={attn}
            onRow={(a) =>
              openRec({
                type: 'act',
                id: a.id,
              })
            }
            empty="No delayed or at-risk activities."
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
                k: 'actual',
                label: 'Actual / planned',
                render: (a) => `${a.actual}% / ${pct(a.planned)}`,
                sort: (a) => a.sv,
              },
              {
                k: 'st',
                label: 'Status',
                render: (a) => <StatusBadge st={a.st} label={a.label} title={a.reasons.join('; ')} />,
                sort: (a) => -RANK[a.st],
              },
            ]}
          />
        </Card>
        <Card
          title="Upcoming material requirements"
          icon="Package"
          desc="Required on site within the next 30 days or overdue"
          actions={
            <Btn size="sm" onClick={() => nav('procurement')}>
              Open procurement
            </Btn>
          }
        >
          <Table
            caption="Upcoming material requirements"
            rows={upcomingMat}
            onRow={(p) =>
              openRec({
                type: 'proc',
                id: p.id,
              })
            }
            empty="No materials required in the next 30 days."
            cols={[
              {
                k: 'item',
                label: 'Material',
                tdCls: 'min-w-[180px]',
              },
              {
                k: 'act',
                label: 'Activity',
              },
              {
                k: 'required',
                label: 'Required',
                render: (p) => fmtD(p.required),
              },
              {
                k: 'expected',
                label: 'Expected',
                render: (p) => fmtD(p.expected),
              },
              {
                k: 'st',
                label: 'Status',
                render: (p) => <StatusBadge st={p.st} label={p.label} title={p.reasons.join('; ')} />,
                sort: (p) => -RANK[p.st],
              },
            ]}
          />
        </Card>
        <Card title="Late procurement items" icon="Truck">
          {late.length === 0 ? (
            <Empty icon="CircleCheck" title="No late procurement items" />
          ) : (
            <ul className="divide-y divide-line">
              {late.map((p) => (
                <li key={p.id} className="py-2 flex gap-2 items-start">
                  <StatusBadge st={p.st} label={p.label} />
                  <div className="min-w-0 flex-1">
                    <RecLink
                      refObj={{
                        type: 'proc',
                        id: p.id,
                      }}
                    >
                      {p.id} {p.item}
                    </RecLink>
                    <div className="text-xs text-sub">
                      {p.reasons[0]}
                      {'. Schedule effect: '}
                      {p.effect}.
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Budget warnings" icon="WalletCards">
          {budgetWarn.length === 0 ? (
            <Empty icon="CircleCheck" title="All cost items within budget" />
          ) : (
            <ul className="divide-y divide-line">
              {budgetWarn.map((c) => (
                <li key={c.id} className="py-2 flex gap-2 items-start">
                  <StatusBadge st={c.st} label={c.label} />
                  <div className="min-w-0 flex-1">
                    <RecLink
                      refObj={{
                        type: 'cost',
                        id: c.id,
                      }}
                    >
                      {c.code} {c.desc}
                    </RecLink>
                    <div className="text-xs text-sub">
                      {'Forecast '}
                      {peso(c.forecast)}
                      {' is '}
                      {pct(c.ratio * 100, 1)}
                      {' of the revised budget '}
                      {peso(c.revised)}
                      {' (variance '}
                      {peso(c.variance)}).
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Upcoming milestones" icon="Milestone">
          {upcomingMs.length === 0 ? (
            <Empty icon="CircleCheck" title="All milestones achieved" />
          ) : (
            <ul className="divide-y divide-line">
              {upcomingMs.map((m) => (
                <li key={m.id} className="py-2 flex items-center gap-3">
                  <Icon n="Milestone" s={18} className="text-cst" />
                  <div className="flex-1 min-w-0">
                    <RecLink
                      refObj={{
                        type: 'act',
                        id: m.id,
                      }}
                    >
                      {m.name}
                    </RecLink>
                    <div className="text-xs text-sub">
                      {fmtD(m.pf)}
                      {' ('}
                      {diff(rd, m.pf)}
                      {' days away)'}
                    </div>
                  </div>
                  <StatusBadge st={m.st} label={m.label} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card
          title={mine.length ? 'Actions assigned to me' : 'Assigned actions'}
          icon="ListTodo"
          actions={
            <Btn size="sm" onClick={() => nav('actions')}>
              Open tracker
            </Btn>
          }
        >
          <ul className="divide-y divide-line">
            {(mine.length ? mine : openActs).slice(0, 6).map((a) => (
              <li key={a.id} className="py-2 flex items-start gap-2">
                <StatusBadge st={caSt(a.eff)} label={a.eff} />
                <div className="min-w-0 flex-1">
                  <RecLink
                    refObj={{
                      type: 'ca',
                      id: a.id,
                    }}
                  >
                    {a.id}
                  </RecLink>{' '}
                  <span className="text-sm">{a.action}</span>
                  <div className="text-xs text-sub">
                    {a.assignee}
                    {'; due '}
                    {fmtD(a.due)}
                    {'; '}
                    {a.progress}% complete
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card
          title="Recent updates"
          icon="History"
          actions={
            <Btn size="sm" onClick={() => nav('history')}>
              View history
            </Btn>
          }
        >
          <ul className="divide-y divide-line">
            {recent.map((a) => (
              <li key={a.id} className="py-2 text-sm">
                <span className="font-semibold">{a.user}</span> <span className="text-sub">({a.role})</span>
                {': '}
                {a.action} <span className="text-sub">on</span> {a.record}
                {a.next && a.next !== '\u2014' ? (
                  <span className="text-sub">
                    {' \u2192 '}
                    {a.next}
                  </span>
                ) : null}
                <div className="text-xs text-sub">{fmtDT(a.ts)}</div>
              </li>
            ))}
          </ul>
        </Card>
        <Card
          title="Recent documents"
          icon="FileText"
          actions={
            <Btn size="sm" onClick={() => nav('documents')}>
              Open documents
            </Btn>
          }
        >
          <ul className="divide-y divide-line">
            {recentDocs.map((d) => (
              <li key={d.id} className="py-2 flex items-center gap-2">
                <Icon n="Paperclip" s={16} className="text-sub" />
                <div className="flex-1 min-w-0">
                  <RecLink
                    refObj={{
                      type: 'doc',
                      id: d.id,
                    }}
                  >
                    {d.name}
                  </RecLink>
                  <div className="text-xs text-sub">
                    {d.category}
                    {'; '}
                    {fmtD(d.date)}
                    {'; '}
                    {d.by}
                  </div>
                </div>
                <Chip tone={d.review === 'Pending Review' ? 'orange' : 'gray'}>{d.review}</Chip>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card
        title="Latest project photographs"
        icon="Camera"
        desc="Illustrated placeholders; no actual site photographs are included"
        actions={
          <Btn
            size="sm"
            onClick={() =>
              nav('documents', {
                folder: 'Progress photographs',
              })
            }
          >
            Open folder
          </Btn>
        }
      >
        {photos.length === 0 ? (
          <Empty
            icon="Camera"
            title="No progress photographs yet"
            text="Upload photographs in Documents under Progress photographs."
          />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {photos.map((d, i) => (
              <button
                type="button"
                key={d.id}
                className="text-left"
                onClick={() =>
                  openRec({
                    type: 'doc',
                    id: d.id,
                  })
                }
                aria-label={`Open ${d.name}`}
              >
                <SitePhoto seed={i} caption={`${d.name} (${fmtD(d.date)})`} />
              </button>
            ))}
          </div>
        )}
      </Card>
      <Modal open={!!drill} onClose={() => setDrill(null)} title={drill ? drills[drill].title : ''} icon="Eye" size="lg">
        {drill &&
          (drills[drill].rows.length === 0 ? (
            <Empty icon="CircleCheck" title="No records" text="Nothing is currently causing this status." />
          ) : (
            <Table
              rows={drills[drill].rows}
              rowKey="id"
              onRow={(r) => {
                setDrill(null);
                openRec(r.ref);
              }}
              cols={[
                {
                  k: 'module',
                  label: 'Module',
                },
                {
                  k: 'id',
                  label: 'Record',
                },
                {
                  k: 'name',
                  label: 'Description',
                  tdCls: 'min-w-[200px]',
                },
                {
                  k: 'st',
                  label: 'Status',
                  render: (r) => <StatusBadge st={r.st} label={r.label} />,
                  sort: (r) => -RANK[r.st],
                },
                {
                  k: 'why',
                  label: 'Reason',
                  tdCls: 'min-w-[220px] text-sub',
                },
              ]}
            />
          ))}
      </Modal>
    </div>
  );
}
