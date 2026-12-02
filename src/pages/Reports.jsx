/* PMS — Project Monitoring System. Twelve report types with print, HTML and CSV export. */
import { useEffect, useMemo, useState } from 'react';
import * as RC from 'recharts';
import {
  CA_STATUS,
  DEMO_LABEL,
  DISCLAIMER,
  MONTHS,
  PRIORITIES,
  ST,
  STAGE_SHORT,
  TAGLINE,
  addDays,
  fmtD,
  iso,
  pad,
  pct,
  peso,
  pesoM,
  pesoSigned,
  pl,
  pts,
  sum,
  toCSV,
  validDate,
  worst,
} from '../lib/core';
import { computeAll, sCurve } from '../lib/engine';
import {
  Btn,
  CAT_COLORS,
  CHART_COLORS,
  Card,
  Empty,
  Icon,
  LogoMark,
  PageHead,
  Select,
  StatusBadge,
  caSt,
  prioSt,
  tickStyle,
  useApp,
} from '../components/ui';
import { byCategory, monthlyCost } from './Dashboard';

export const REPORT_TYPES = [
  {
    k: 'exec',
    name: 'Executive Summary Report',
    icon: 'LayoutDashboard',
    desc: 'One-page overview of schedule, cost and procurement with priority alerts.',
  },
  {
    k: 'schedule',
    name: 'Schedule Status Report',
    icon: 'CalendarDays',
    desc: 'Planned versus actual progress and the status of every activity.',
  },
  {
    k: 'delayed',
    name: 'Delayed Activities Report',
    icon: 'TriangleAlert',
    desc: 'Delayed and at-risk activities with causes and corrective actions.',
  },
  {
    k: 'cost',
    name: 'Cost Status Report',
    icon: 'PhilippinePeso',
    desc: 'Budget, actual, committed and forecast cost by cost code.',
  },
  {
    k: 'variance',
    name: 'Cost Variance Report',
    icon: 'TrendingDown',
    desc: 'Forecast variance by cost item, largest overruns first.',
  },
  {
    k: 'procurement',
    name: 'Procurement Status Report',
    icon: 'ShoppingCart',
    desc: 'Every procurement item with stage, dates and schedule effect.',
  },
  {
    k: 'late',
    name: 'Late Delivery Report',
    icon: 'Truck',
    desc: 'Late, critical and at-risk deliveries and their effect on activities.',
  },
  {
    k: 'integrated',
    name: 'Integrated Schedule-Cost-Procurement Report',
    icon: 'Link',
    desc: 'Linked activity, material and cost records with combined status.',
  },
  {
    k: 'risk',
    name: 'Risk and Issue Report',
    icon: 'Flag',
    desc: 'Open and closed risks and issues by priority.',
  },
  {
    k: 'ca',
    name: 'Corrective-Action Report',
    icon: 'Wrench',
    desc: 'Corrective actions, owners, due dates and progress.',
  },
  {
    k: 'weekly',
    name: 'Weekly Progress Report',
    icon: 'ClipboardList',
    desc: 'Updates in the last 7 days and the two-week look-ahead.',
  },
  {
    k: 'monthly',
    name: 'Monthly Project Report',
    icon: 'FileText',
    desc: 'Month-end report covering all monitoring modules.',
  },
];
export const periodRange = (period, rd, P) => {
  if (period === 'Weekly')
    return {
      from: addDays(rd, -6),
      to: rd,
      label: `Week ending ${fmtD(rd)} (${fmtD(addDays(rd, -6))} to ${fmtD(rd)})`,
    };
  if (period === 'Monthly') {
    const from = rd.slice(0, 8) + '01';
    return {
      from,
      to: rd,
      label: `${MONTHS[+rd.slice(5, 7) - 1]} ${rd.slice(0, 4)} (${fmtD(from)} to ${fmtD(rd)})`,
    };
  }
  return {
    from: P.start,
    to: rd,
    label: `Project to date (${fmtD(P.start)} to ${fmtD(rd)})`,
  };
};
export function buildReport(type, C, db, range, stF) {
  const T = C.T;
  const keep = (r) => !stF || r.st === stF;
  const openCAs = C.actions.filter((a) => !['Completed', 'Cancelled'].includes(a.eff));
  const actCols = [
    {
      k: 'id',
      label: 'ID',
    },
    {
      k: 'name',
      label: 'Activity',
    },
    {
      k: 'pf',
      label: 'Planned finish',
      v: (a) => fmtD(a.pf),
    },
    {
      k: 'planned',
      label: 'Planned',
      v: (a) => pct(a.planned, 1),
    },
    {
      k: 'actual',
      label: 'Actual',
      v: (a) => `${a.actual}%`,
    },
    {
      k: 'sv',
      label: 'Variance',
      v: (a) => pts(a.sv),
    },
    {
      k: 'st',
      label: 'Status',
      badge: (a) => [a.st, a.label],
    },
  ];
  const costCols = [
    {
      k: 'code',
      label: 'Code',
    },
    {
      k: 'desc',
      label: 'Description',
    },
    {
      k: 'revised',
      label: 'Revised budget',
      v: (c) => peso(c.revised),
      num: true,
    },
    {
      k: 'committed',
      label: 'Committed',
      v: (c) => peso(c.committed),
      num: true,
    },
    {
      k: 'actual',
      label: 'Actual',
      v: (c) => peso(c.actual),
      num: true,
    },
    {
      k: 'forecast',
      label: 'Forecast',
      v: (c) => peso(c.forecast),
      num: true,
    },
    {
      k: 'variance',
      label: 'Variance',
      v: (c) => pesoSigned(c.variance),
      num: true,
    },
    {
      k: 'st',
      label: 'Status',
      badge: (c) => [c.st, c.label],
    },
  ];
  const procCols = [
    {
      k: 'id',
      label: 'ID',
    },
    {
      k: 'item',
      label: 'Item',
    },
    {
      k: 'act',
      label: 'Activity',
    },
    {
      k: 'stage',
      label: 'Stage',
      v: (p) => STAGE_SHORT[p.stage],
    },
    {
      k: 'required',
      label: 'Required',
      v: (p) => fmtD(p.required),
    },
    {
      k: 'expected',
      label: 'Expected',
      v: (p) => fmtD(p.expected),
    },
    {
      k: 'actualDate',
      label: 'Delivered',
      v: (p) => fmtD(p.actualDate),
    },
    {
      k: 'st',
      label: 'Status',
      badge: (p) => [p.st, p.label],
    },
  ];
  const caCols = [
    {
      k: 'id',
      label: 'ID',
    },
    {
      k: 'action',
      label: 'Required action',
    },
    {
      k: 'related',
      label: 'Related',
    },
    {
      k: 'assignee',
      label: 'Responsible',
    },
    {
      k: 'due',
      label: 'Due',
      v: (a) => fmtD(a.due),
    },
    {
      k: 'progress',
      label: 'Progress',
      v: (a) => `${a.progress}%`,
    },
    {
      k: 'eff',
      label: 'Status',
      badge: (a) => [caSt(a.eff), a.eff],
    },
  ];
  const kSched = {
    l: 'Schedule status',
    v: C.schedSt === 'red' ? 'Delayed' : C.schedSt === 'yellow' ? 'At Risk' : 'On Track',
    st: C.schedSt,
  };
  const kCost = {
    l: 'Cost status',
    v: C.costSt === 'red' ? 'Over Budget' : C.costSt === 'yellow' ? 'Budget Warning' : 'Within Budget',
    st: C.costSt,
  };
  const kProc = {
    l: 'Procurement status',
    v: C.procSt === 'red' ? 'Late or Critical' : C.procSt === 'yellow' ? 'Delivery Risk' : 'On Schedule',
    st: C.procSt,
  };
  const kOverall = {
    l: 'Overall status',
    v: C.overallLabel,
    st: C.overallSt,
  };
  const kProg = [
    {
      l: 'Planned progress',
      v: pct(C.plannedProg, 1),
    },
    {
      l: 'Actual progress',
      v: pct(C.actualProg, 1),
    },
    {
      l: 'Schedule variance',
      v: pts(C.sv),
      st: C.schedSt,
    },
  ];
  const kMoney = [
    {
      l: 'Revised budget',
      v: peso(T.revised),
    },
    {
      l: 'Actual cost',
      v: peso(T.actual),
    },
    {
      l: 'Committed cost',
      v: peso(T.committed),
    },
    {
      l: 'Forecast at completion',
      v: peso(T.forecast),
      st: T.st,
    },
    {
      l: 'Cost variance',
      v: pesoSigned(T.variance),
      st: T.variance < 0 ? 'red' : 'green',
    },
  ];
  const late = C.procActive.filter((p) => p.st === 'red');
  const risky = C.procActive.filter((p) => p.st === 'yellow');
  const delayed = C.acts.filter((a) => !a.closed && ['red', 'yellow'].includes(a.st));
  const over = C.costs.filter((c) => c.st === 'red');
  const problems = [
    ...C.warnings.map((w) => w.title),
    ...C.acts.filter((a) => !a.closed && a.st === 'red' && !a.isCritical).map((a) => `${a.id} ${a.name}: ${a.reasons[0]}.`),
  ];
  const recs = [
    ...new Set(
      [
        ...C.warnings.map((w) => w.recommend),
        over.length
          ? 'Hold a cost review for over-budget items before committing further purchase orders on those cost codes.'
          : null,
        delayed.length
          ? `Review the recovery plan for ${pl(delayed.length, 'delayed or at-risk activity', 'delayed or at-risk activities')} in the next coordination meeting.`
          : null,
        openCAs.some((a) => a.eff === 'Overdue')
          ? 'Follow up overdue corrective actions and confirm new completion dates with the responsible persons.'
          : null,
        risky.length ? 'Confirm expected delivery dates in writing for materials with delivery risk.' : null,
      ].filter(Boolean),
    ),
  ];
  const curve = {
    kind: 'scurve',
    title: 'Planned versus actual progress (S-curve)',
    data: sCurve(C.acts, C.P, C.rd),
  };
  const catChart = {
    kind: 'cat',
    title: 'Budget, actual, committed and forecast by category',
    data: byCategory(C),
  };
  const base = {
    problems,
    recs,
    cas: openCAs,
  };
  const inRange = (d) => validDate(d) && d >= range.from && d <= range.to;
  switch (type) {
    case 'exec':
      return {
        ...base,
        summary: `${C.overallText} Actual progress is ${pct(C.actualProg, 1)} against ${pct(C.plannedProg, 1)} planned. The forecast at completion is ${peso(T.forecast)} against a revised budget of ${peso(T.revised)} (${T.label.toLowerCase()}). ${pl(late.length, 'procurement item')} ${late.length === 1 ? 'is' : 'are'} late or critical and ${pl(openCAs.length, 'corrective action')} ${openCAs.length === 1 ? 'is' : 'are'} open.`,
        kpis: [kOverall, kSched, kCost, kProc, ...kProg, ...kMoney.slice(2)],
        charts: [curve, catChart],
        tables: [
          {
            title: 'Priority alerts',
            cols: [
              {
                k: 'module',
                label: 'Module',
              },
              {
                k: 'title',
                label: 'Alert',
              },
              {
                k: 'recommend',
                label: 'Recommended action',
              },
              {
                k: 'st',
                label: 'Status',
                badge: (w) => [w.st, 'Critical'],
              },
            ],
            rows: C.warnings.filter(keep),
          },
        ],
      };
    case 'schedule':
      return {
        ...base,
        summary: `The schedule is ${kSched.v.toLowerCase()}: ${C.schedCounts.red || 0} delayed, ${C.schedCounts.yellow || 0} at risk, ${C.schedCounts.green || 0} on track, ${C.schedCounts.gray || 0} not started and ${C.schedCounts.done} completed activities. Schedule variance is ${pts(C.sv)}.`,
        kpis: [
          kSched,
          ...kProg,
          {
            l: 'Delayed activities',
            v: C.schedCounts.red || 0,
            st: C.schedCounts.red ? 'red' : 'green',
          },
          {
            l: 'Next milestone',
            v: C.nextMs ? `${C.nextMs.name} (${fmtD(C.nextMs.pf)})` : 'None',
          },
        ],
        charts: [curve],
        tables: [
          {
            title: 'Activity status',
            cols: actCols,
            rows: C.acts.filter(keep),
          },
          {
            title: 'Milestones',
            cols: [
              {
                k: 'name',
                label: 'Milestone',
              },
              {
                k: 'pf',
                label: 'Planned date',
                v: (m) => fmtD(m.pf),
              },
              {
                k: 'af',
                label: 'Achieved',
                v: (m) => fmtD(m.af),
              },
              {
                k: 'st',
                label: 'Status',
                badge: (m) => [m.st, m.label],
              },
            ],
            rows: C.milestones.filter(keep),
          },
        ],
      };
    case 'delayed':
      return {
        ...base,
        cas: openCAs.filter((a) => delayed.some((d) => d.id === a.related)),
        summary: `${pl(delayed.length, 'activity is', 'activities are')} delayed or at risk at ${fmtD(C.rd)}. The main causes recorded are listed below with the linked corrective actions.`,
        kpis: [
          {
            l: 'Delayed',
            v: C.schedCounts.red || 0,
            st: 'red',
          },
          {
            l: 'At risk',
            v: C.schedCounts.yellow || 0,
            st: 'yellow',
          },
          {
            l: 'Schedule variance',
            v: pts(C.sv),
            st: C.schedSt,
          },
        ],
        charts: [
          {
            kind: 'actbars',
            title: 'Planned versus actual progress of delayed activities',
            data: delayed.map((a) => ({
              name: a.id,
              planned: +a.planned.toFixed(0),
              actual: a.actual,
            })),
          },
        ],
        tables: [
          {
            title: 'Delayed and at-risk activities',
            cols: [
              ...actCols.slice(0, 2),
              {
                k: 'reason',
                label: 'Delay cause / status reason',
                v: (a) => a.reason || a.reasons[0],
              },
              {
                k: 'ca',
                label: 'Corrective action',
                v: (a) =>
                  C.actions
                    .filter((x) => x.related === a.id)
                    .map((x) => `${x.id} (${x.eff})`)
                    .join(', ') || 'None',
              },
              actCols[5],
              actCols[6],
            ],
            rows: delayed.filter(keep),
          },
        ],
      };
    case 'cost':
      return {
        ...base,
        summary: `Actual cost to date is ${peso(T.actual)} (${pct(T.usedPct, 1)} of the revised budget) with ${peso(T.committed)} committed. The forecast at completion is ${peso(T.forecast)}, a variance of ${pesoSigned(T.variance)}. ${pl(over.length, 'cost item is', 'cost items are')} over budget.`,
        kpis: [
          kCost,
          {
            l: 'Contract amount',
            v: peso(T.contract),
          },
          ...kMoney,
          {
            l: 'Contingency balance',
            v: peso(T.contingency),
          },
        ],
        charts: [
          catChart,
          {
            kind: 'monthly',
            title: 'Monthly and cumulative actual cost',
            data: monthlyCost(C),
          },
        ],
        tables: [
          {
            title: 'Cost register',
            cols: costCols,
            rows: C.costs.filter(keep),
          },
          {
            title: 'Cost transactions in the period',
            cols: [
              {
                k: 'date',
                label: 'Date',
                v: (h) => fmtD(h.date),
              },
              {
                k: 'code',
                label: 'Code',
              },
              {
                k: 'type',
                label: 'Type',
              },
              {
                k: 'amount',
                label: 'Amount',
                v: (h) => pesoSigned(h.amount),
                num: true,
              },
              {
                k: 'ref',
                label: 'Reference',
              },
            ],
            rows: C.costs.flatMap((c) =>
              c.history
                .filter((h) => inRange(h.date))
                .map((h) => ({
                  ...h,
                  code: c.code,
                })),
            ),
          },
        ],
      };
    case 'variance': {
      const rows = [...C.costs].filter(keep).sort((a, b) => a.variance - b.variance);
      return {
        ...base,
        summary: `Total forecast variance is ${pesoSigned(T.variance)}. Items are ordered from the largest overrun. A negative variance means the forecast exceeds the revised budget.`,
        kpis: [
          {
            l: 'Total variance',
            v: pesoSigned(T.variance),
            st: T.variance < 0 ? 'red' : 'green',
          },
          {
            l: 'Over budget items',
            v: over.length,
            st: over.length ? 'red' : 'green',
          },
          {
            l: 'Budget warnings',
            v: C.costs.filter((c) => c.st === 'yellow').length,
            st: 'yellow',
          },
        ],
        charts: [
          {
            kind: 'variance',
            title: 'Forecast variance by cost item',
            data: rows.map((c) => ({
              name: c.code,
              variance: c.variance,
            })),
          },
        ],
        tables: [
          {
            title: 'Cost variance',
            cols: [
              ...costCols.slice(0, 3),
              costCols[5],
              costCols[6],
              {
                k: 'ratio',
                label: 'Forecast / budget',
                v: (c) => pct(c.ratio * 100, 1),
              },
              costCols[7],
            ],
            rows,
          },
        ],
      };
    }
    case 'procurement':
      return {
        ...base,
        summary: `${pl(C.procs.length, 'procurement item')} are tracked: ${C.procs.filter((p) => p.closed).length} delivered or closed, ${late.length} late or critical and ${risky.length} with delivery risk. Open purchase orders total ${peso(
          sum(
            C.procs.filter((p) => p.poNo && !p.invoiced),
            'poAmount',
          ),
        )} in committed cost.`,
        kpis: [
          kProc,
          {
            l: 'Pending requests',
            v: C.procs.filter((p) => !p.closed && p.stage <= 4).length,
          },
          {
            l: 'Open purchase orders',
            v: C.procs.filter((p) => p.poNo && !p.invoiced).length,
          },
          {
            l: 'Late or critical',
            v: late.length,
            st: late.length ? 'red' : 'green',
          },
          {
            l: 'Delivery risk',
            v: risky.length,
            st: risky.length ? 'yellow' : 'green',
          },
        ],
        charts: [
          {
            kind: 'stages',
            title: 'Items by procurement stage',
            data: STAGE_SHORT.map((s, i) => ({
              name: s,
              value: C.procs.filter((p) => p.stage === i).length,
            })),
          },
        ],
        tables: [
          {
            title: 'Procurement register',
            cols: [
              ...procCols,
              {
                k: 'poAmount',
                label: 'PO amount',
                v: (p) => (p.poNo ? peso(p.poAmount) : '\u2014'),
                num: true,
              },
            ],
            rows: C.procs.filter(keep),
          },
        ],
      };
    case 'late':
      return {
        ...base,
        cas: openCAs.filter((a) => [...late, ...risky].some((p) => p.id === a.related)),
        summary: `${pl(late.length, 'item is', 'items are')} late or critical and ${pl(risky.length, 'item has', 'items have')} delivery risk. The schedule effect on linked activities is shown for each item.`,
        kpis: [
          {
            l: 'Late or critical',
            v: late.length,
            st: 'red',
          },
          {
            l: 'Delivery risk',
            v: risky.length,
            st: 'yellow',
          },
        ],
        charts: [],
        tables: [
          {
            title: 'Late and at-risk deliveries',
            cols: [
              ...procCols.slice(0, 2),
              procCols[4],
              procCols[5],
              {
                k: 'reason',
                label: 'Reason',
                v: (p) => p.reasons[0],
              },
              {
                k: 'effect',
                label: 'Schedule effect',
              },
              procCols[7],
            ],
            rows: [...late, ...risky].filter(keep),
          },
        ],
      };
    case 'integrated': {
      const rows = C.procs
        .filter((p) => p.act)
        .map((p) => {
          const a = C.actById[p.act] || {};
          const c = C.costById[p.costId] || {};
          return {
            id: p.id,
            act: `${a.id || p.act} ${a.name || ''}`,
            ast: a.st,
            alabel: a.label,
            item: p.item,
            pst: p.st,
            plabel: p.label,
            cost: c.code || '\u2014',
            cst: c.st,
            clabel: c.label,
            effect: p.effect,
            st: worst([a.st === 'gray' ? 'green' : a.st, p.st, c.st].filter(Boolean)),
          };
        });
      return {
        ...base,
        summary: `This report links each activity to its required materials and cost codes. ${C.overallText}`,
        kpis: [kOverall, kSched, kCost, kProc],
        charts: [curve],
        tables: [
          {
            title: 'Linked schedule, procurement and cost records',
            cols: [
              {
                k: 'act',
                label: 'Activity',
              },
              {
                k: 'ast',
                label: 'Schedule',
                badge: (r) => [r.ast || 'gray', r.alabel || '\u2014'],
              },
              {
                k: 'item',
                label: 'Material',
              },
              {
                k: 'pst',
                label: 'Procurement',
                badge: (r) => [r.pst, r.plabel],
              },
              {
                k: 'cost',
                label: 'Cost code',
              },
              {
                k: 'cst',
                label: 'Cost',
                badge: (r) => [r.cst || 'gray', r.clabel || '\u2014'],
              },
              {
                k: 'effect',
                label: 'Schedule effect',
              },
            ],
            rows: rows.filter(keep),
          },
          {
            title: 'Cross-module warnings',
            cols: [
              {
                k: 'module',
                label: 'Module',
              },
              {
                k: 'title',
                label: 'Warning',
              },
              {
                k: 'recommend',
                label: 'Recommended action',
              },
            ],
            rows: C.warnings,
          },
        ],
      };
    }
    case 'risk': {
      const rs = C.risks.map((r) => ({
        ...r,
        st: prioSt(r.priority),
      }));
      return {
        ...base,
        cas: openCAs.filter((a) => C.risks.some((r) => r.id === a.related)),
        summary: `${pl(rs.filter((r) => !['Resolved', 'Closed'].includes(r.status)).length, 'risk or issue', 'risks and issues')} remain open, including ${rs.filter((r) => r.priority === 'Critical' && !['Resolved', 'Closed'].includes(r.status)).length} critical.`,
        kpis: [
          {
            l: 'Open issues',
            v: rs.filter((r) => r.type === 'Issue' && !['Resolved', 'Closed'].includes(r.status)).length,
            st: 'yellow',
          },
          {
            l: 'Open risks',
            v: rs.filter((r) => r.type === 'Risk' && !['Resolved', 'Closed'].includes(r.status)).length,
          },
          {
            l: 'Critical',
            v: rs.filter((r) => r.priority === 'Critical' && !['Resolved', 'Closed'].includes(r.status)).length,
            st: 'red',
          },
        ],
        charts: [
          {
            kind: 'prio',
            title: 'Open records by priority',
            data: PRIORITIES.map((p) => ({
              name: p,
              value: rs.filter((r) => r.priority === p && !['Resolved', 'Closed'].includes(r.status)).length,
            })),
          },
        ],
        tables: [
          {
            title: 'Risk and issue register',
            cols: [
              {
                k: 'id',
                label: 'ID',
              },
              {
                k: 'type',
                label: 'Type',
              },
              {
                k: 'title',
                label: 'Title',
              },
              {
                k: 'owner',
                label: 'Owner',
              },
              {
                k: 'due',
                label: 'Due',
                v: (r) => fmtD(r.due),
              },
              {
                k: 'status',
                label: 'Status',
              },
              {
                k: 'st',
                label: 'Priority',
                badge: (r) => [r.st, r.priority],
              },
            ],
            rows: rs.filter(keep),
          },
        ],
      };
    }
    case 'ca': {
      const rows = C.actions.map((a) => ({
        ...a,
        st: caSt(a.eff),
      }));
      return {
        ...base,
        cas: [],
        summary: `${pl(rows.length, 'corrective action')} recorded: ${rows.filter((a) => a.eff === 'Completed').length} completed, ${rows.filter((a) => a.eff === 'Overdue').length} overdue and ${openCAs.length} open.`,
        kpis: [
          {
            l: 'Open',
            v: openCAs.length,
          },
          {
            l: 'Overdue',
            v: rows.filter((a) => a.eff === 'Overdue').length,
            st: 'red',
          },
          {
            l: 'For review',
            v: rows.filter((a) => a.eff === 'For Review').length,
            st: 'blue',
          },
          {
            l: 'Completed',
            v: rows.filter((a) => a.eff === 'Completed').length,
            st: 'green',
          },
        ],
        charts: [
          {
            kind: 'castatus',
            title: 'Corrective actions by status',
            data: CA_STATUS.map((s) => ({
              name: s,
              value: rows.filter((a) => a.eff === s).length,
              color: ST[caSt(s)].dot,
            })),
          },
        ],
        tables: [
          {
            title: 'Corrective actions',
            cols: caCols,
            rows: rows.filter(keep),
          },
        ],
      };
    }
    case 'weekly': {
      const upd = C.acts.filter((a) => inRange(a.at) || inRange(a.as) || inRange(a.af));
      const del = C.procs.filter((p) => inRange(p.actualDate));
      const txn = C.costs.flatMap((c) =>
        c.history
          .filter((h) => inRange(h.date))
          .map((h) => ({
            ...h,
            code: c.code,
          })),
      );
      const ahead = C.acts.filter((a) => !a.closed && a.ps <= addDays(C.rd, 14) && a.pf >= C.rd);
      return {
        ...base,
        summary: `During ${range.label}, ${pl(upd.length, 'activity was', 'activities were')} updated, ${pl(del.length, 'delivery was', 'deliveries were')} received and ${pl(txn.length, 'cost transaction was', 'cost transactions were')} recorded. ${C.overallText}`,
        kpis: [
          kOverall,
          ...kProg,
          {
            l: 'Deliveries this period',
            v: del.length,
          },
          {
            l: 'Cost recorded this period',
            v: peso(
              sum(
                txn.filter((h) => /Actual|Invoice|Delay/.test(h.type)),
                'amount',
              ),
            ),
          },
        ],
        charts: [],
        tables: [
          {
            title: 'Activities updated this period',
            cols: actCols,
            rows: upd.filter(keep),
          },
          {
            title: 'Deliveries received this period',
            cols: procCols,
            rows: del.filter(keep),
          },
          {
            title: 'Two-week look-ahead',
            cols: [
              actCols[0],
              actCols[1],
              {
                k: 'ps',
                label: 'Start',
                v: (a) => fmtD(a.ps),
              },
              actCols[2],
              actCols[4],
              actCols[6],
            ],
            rows: ahead.filter(keep),
          },
        ],
      };
    }
    case 'monthly':
    default: {
      const ms = C.milestones;
      return {
        ...base,
        summary: `${range.label}. ${C.overallText} Actual progress ${pct(C.actualProg, 1)} versus ${pct(C.plannedProg, 1)} planned; forecast at completion ${peso(T.forecast)} versus revised budget ${peso(T.revised)}; ${late.length} late or critical deliveries; ${openCAs.length} open corrective actions.`,
        kpis: [kOverall, kSched, kCost, kProc, ...kProg, ...kMoney],
        charts: [
          curve,
          catChart,
          {
            kind: 'monthly',
            title: 'Monthly and cumulative actual cost',
            data: monthlyCost(C),
          },
        ],
        tables: [
          {
            title: 'Milestones',
            cols: [
              {
                k: 'name',
                label: 'Milestone',
              },
              {
                k: 'pf',
                label: 'Planned',
                v: (m) => fmtD(m.pf),
              },
              {
                k: 'af',
                label: 'Achieved',
                v: (m) => fmtD(m.af),
              },
              {
                k: 'st',
                label: 'Status',
                badge: (m) => [m.st, m.label],
              },
            ],
            rows: ms.filter(keep),
          },
          {
            title: 'Delayed and at-risk activities',
            cols: actCols,
            rows: delayed.filter(keep),
          },
          {
            title: 'Cost items requiring attention',
            cols: costCols,
            rows: C.costs.filter((c) => c.st !== 'green').filter(keep),
          },
          {
            title: 'Procurement requiring attention',
            cols: procCols,
            rows: C.procActive.filter((p) => p.st !== 'green').filter(keep),
          },
        ],
      };
    }
  }
}
export function ReportChart({ c }) {
  if (!RC) return <div className="text-sm text-sub border border-dashed border-line rounded-lg p-4">Chart unavailable.</div>;
  const H = 230;
  const ax = {
    tick: tickStyle,
  };
  let chart = null;
  if (c.kind === 'scurve')
    chart = (
      <RC.LineChart
        data={c.data}
        margin={{
          top: 8,
          right: 12,
          left: -12,
          bottom: 0,
        }}
      >
        <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
        <RC.XAxis dataKey="label" {...ax} />
        <RC.YAxis domain={[0, 100]} unit="%" {...ax} />
        <RC.Legend
          wrapperStyle={{
            fontSize: 11,
          }}
        />
        <RC.Line
          isAnimationActive={false}
          dataKey="planned"
          name="Planned"
          stroke={CHART_COLORS.planned}
          strokeDasharray="6 4"
          strokeWidth={2}
          dot={false}
        />
        <RC.Line
          isAnimationActive={false}
          dataKey="actual"
          name="Actual"
          stroke={CHART_COLORS.actual}
          strokeWidth={2.5}
          dot={{
            r: 2,
          }}
        />
      </RC.LineChart>
    );
  if (c.kind === 'cat')
    chart = (
      <RC.BarChart
        data={c.data}
        margin={{
          top: 8,
          right: 8,
          left: 4,
          bottom: 0,
        }}
      >
        <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
        <RC.XAxis dataKey="short" {...ax} interval={0} angle={-25} textAnchor="end" height={46} />
        <RC.YAxis tickFormatter={pesoM} width={58} {...ax} />
        <RC.Legend
          wrapperStyle={{
            fontSize: 11,
          }}
        />
        <RC.Bar isAnimationActive={false} dataKey="budget" name="Revised budget" fill="#CBD5E1" />
        <RC.Bar isAnimationActive={false} dataKey="actual" name="Actual" fill={CHART_COLORS.actual} />
        <RC.Bar isAnimationActive={false} dataKey="committed" name="Committed" fill={CHART_COLORS.orange} />
        <RC.Bar isAnimationActive={false} dataKey="forecast" name="Forecast" fill={CHART_COLORS.light} />
      </RC.BarChart>
    );
  if (c.kind === 'monthly')
    chart = (
      <RC.ComposedChart
        data={c.data}
        margin={{
          top: 8,
          right: 8,
          left: 4,
          bottom: 0,
        }}
      >
        <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
        <RC.XAxis dataKey="month" {...ax} />
        <RC.YAxis yAxisId="l" tickFormatter={pesoM} width={58} {...ax} />
        <RC.YAxis yAxisId="r" orientation="right" tickFormatter={pesoM} width={58} {...ax} />
        <RC.Legend
          wrapperStyle={{
            fontSize: 11,
          }}
        />
        <RC.Bar isAnimationActive={false} yAxisId="l" dataKey="amount" name="Monthly" fill={CHART_COLORS.blue} />
        <RC.Line
          isAnimationActive={false}
          yAxisId="r"
          dataKey="cumulative"
          name="Cumulative"
          stroke={CHART_COLORS.orange}
          strokeWidth={2}
          dot={false}
        />
      </RC.ComposedChart>
    );
  if (c.kind === 'actbars')
    chart = (
      <RC.BarChart
        data={c.data}
        margin={{
          top: 8,
          right: 8,
          left: -16,
          bottom: 0,
        }}
      >
        <RC.XAxis dataKey="name" {...ax} />
        <RC.YAxis domain={[0, 100]} unit="%" {...ax} />
        <RC.Legend
          wrapperStyle={{
            fontSize: 11,
          }}
        />
        <RC.Bar isAnimationActive={false} dataKey="planned" name="Planned %" fill="#CBD5E1" />
        <RC.Bar isAnimationActive={false} dataKey="actual" name="Actual %" fill={CHART_COLORS.actual} />
      </RC.BarChart>
    );
  if (c.kind === 'variance')
    chart = (
      <RC.BarChart
        data={c.data}
        margin={{
          top: 8,
          right: 8,
          left: 4,
          bottom: 0,
        }}
      >
        <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
        <RC.XAxis dataKey="name" {...ax} interval={0} angle={-30} textAnchor="end" height={46} />
        <RC.YAxis tickFormatter={pesoM} width={58} {...ax} />
        <RC.ReferenceLine y={0} stroke="#64748B" />
        <RC.Bar isAnimationActive={false} dataKey="variance" name="Variance">
          {c.data.map((d) => (
            <RC.Cell key={d.name} fill={d.variance < 0 ? CHART_COLORS.red : CHART_COLORS.green} />
          ))}
        </RC.Bar>
      </RC.BarChart>
    );
  if (['stages', 'prio', 'castatus'].includes(c.kind))
    chart = (
      <RC.BarChart
        data={c.data}
        margin={{
          top: 8,
          right: 8,
          left: -20,
          bottom: 0,
        }}
      >
        <RC.XAxis
          dataKey="name"
          {...ax}
          interval={0}
          angle={c.kind === 'stages' ? -30 : 0}
          textAnchor={c.kind === 'stages' ? 'end' : 'middle'}
          height={c.kind === 'stages' ? 56 : 30}
        />
        <RC.YAxis allowDecimals={false} {...ax} />
        <RC.Bar isAnimationActive={false} dataKey="value" name="Records">
          {c.data.map((d, i) => (
            <RC.Cell
              key={d.name}
              fill={d.color || (c.kind === 'prio' ? ST[prioSt(d.name)].dot : CAT_COLORS[i % CAT_COLORS.length])}
            />
          ))}
        </RC.Bar>
      </RC.BarChart>
    );
  return (
    <figure className="border border-line rounded-lg p-3 break-inside-avoid">
      <figcaption className="text-sm font-semibold text-navy mb-2">{c.title}</figcaption>
      <div
        style={{
          width: '100%',
          height: H,
        }}
      >
        <RC.ResponsiveContainer>{chart}</RC.ResponsiveContainer>
      </div>
    </figure>
  );
}
export function ReportsPage() {
  const { db, session, user, roleName, update, guard, toast, log, can, intent, clearIntent, saveFile, confirm } = useApp();
  const [type, setType] = useState('exec');
  const [pid, setPid] = useState(session.pid);
  const [period, setPeriod] = useState(session.period || 'Monthly');
  const [stF, setStF] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!intent) return;
    if (intent.type) setType(intent.type);
    clearIntent();
  }, [intent]);
  useEffect(() => {
    setPid(session.pid);
  }, [session.pid]);
  useEffect(() => {
    setBusy(true);
    const t = setTimeout(() => setBusy(false), 250);
    return () => clearTimeout(t);
  }, [type, pid, period, stF]);
  const C = useMemo(() => computeAll(db, pid, session.rd), [db, pid, session.rd]);
  if (!C) return <Empty icon="FileText" title="Select a project" />;
  const range = periodRange(period, session.rd, C.P);
  const meta = REPORT_TYPES.find((r) => r.k === type);
  const R = buildReport(type, C, db, range, stF);
  const apKey = `${pid}|${type}|${session.rd}|${period}`;
  const ap = db.reportApprovals[apKey];
  const generated = new Date();
  const fileBase = `PMS_${meta.name.replace(/[^A-Za-z]+/g, '_')}_${C.P.code}_${session.rd}`;
  const doPrint = () => {
    log('Report generated', 'Reports', meta.name, '\u2014', `Printed (${period})`);
    setTimeout(() => window.print(), 50);
  };
  const doHTML = () => {
    const el = document.getElementById('report-doc');
    if (!el) return;
    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${meta.name} \u2014 ${C.P.name}</title><script src="https://cdn.tailwindcss.com"><\/script><script>tailwind.config={theme:{extend:{colors:{navy:'#0B3A6E',brand:'#1769AA',sky2:'#EAF4FC',cst:'#F58220',cstl:'#FFF1E6',pg:'#F5F7FA',line:'#D6DEE8',ink:'#1F2937',sub:'#64748B'},fontFamily:{sans:['Barlow','Arial','sans-serif'],cond:['"Barlow Semi Condensed"','Arial Narrow','sans-serif']}}}}<\/script><link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Semi+Condensed:wght@600;700&display=swap" rel="stylesheet"><style>body{font-family:Barlow,Arial,sans-serif;color:#1F2937;margin:24px;background:#fff}table{border-collapse:collapse;width:100%}th,td{border:1px solid #D6DEE8;padding:4px 6px;font-size:12px;text-align:left}svg{max-width:100%}@media print{body{margin:0}}</style></head><body>${el.outerHTML}</body></html>`;
    saveFile(`${fileBase}.html`, html);
    log('Report generated', 'Reports', meta.name, '\u2014', `Downloaded HTML (${period})`);
  };
  const doCSV = () => {
    const t = R.tables[0];
    if (!t) return;
    saveFile(
      `${fileBase}.csv`,
      toCSV(
        t.rows,
        t.cols.map((c) => ({
          k: c.k,
          label: c.label,
          csv: (r) => (c.badge ? c.badge(r)[1] : c.v ? c.v(r) : r[c.k]),
        })),
      ),
    );
    log('Report generated', 'Reports', meta.name, '\u2014', `Exported CSV (${period})`);
  };
  const approve = async () => {
    if (!guard('Reports', 'a')) return;
    if (
      !(await confirm({
        title: 'Approve report?',
        message: `Approve the ${meta.name} for ${C.P.name}, ${range.label}? Your name and the date will appear on the report.`,
        ok: 'Approve report',
      }))
    )
      return;
    update((d) => {
      d.reportApprovals[apKey] = {
        by: user.name,
        role: roleName,
        date: session.rd,
      };
    });
    log('Report approved', 'Reports', meta.name, 'Draft', 'Approved');
    toast('success', 'Report approved.');
  };
  return (
    <div>
      <div className="no-print">
        <PageHead
          icon="Printer"
          title="Reports"
          desc="Generate print-ready monitoring reports. Every report uses the same live data and status rules as the dashboard."
        />
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-4 mb-4">
          <nav
            aria-label="Report types"
            className="xl:col-span-1 bg-white border border-line rounded-xl p-2 max-h-[560px] overflow-y-auto"
          >
            {REPORT_TYPES.map((r) => (
              <button
                key={r.k}
                type="button"
                onClick={() => setType(r.k)}
                aria-current={type === r.k ? 'true' : void 0}
                className={`w-full text-left flex gap-2.5 px-3 py-2 rounded-lg ${type === r.k ? 'bg-sky2' : 'hover:bg-pg'}`}
              >
                <Icon n={r.icon} s={18} className={type === r.k ? 'text-cst mt-0.5' : 'text-brand mt-0.5'} />
                <span className="min-w-0">
                  <span className={`block text-sm ${type === r.k ? 'font-bold text-navy' : 'font-semibold'}`}>{r.name}</span>
                  <span className="block text-xs text-sub">{r.desc}</span>
                </span>
              </button>
            ))}
          </nav>
          <div className="xl:col-span-3 space-y-3">
            <Card title="Report options" icon="Filter" bodyClass="p-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  label="Project"
                  value={pid}
                  onChange={setPid}
                  options={db.projects
                    .filter((p) => p.status !== 'Archived')
                    .map((p) => ({
                      v: p.id,
                      l: `${p.code} ${p.name}`,
                    }))}
                />
                <Select
                  label="Reporting period"
                  value={period}
                  onChange={setPeriod}
                  options={[
                    {
                      v: 'Weekly',
                      l: 'Weekly',
                    },
                    {
                      v: 'Monthly',
                      l: 'Monthly',
                    },
                    {
                      v: 'To date',
                      l: 'Project to date',
                    },
                  ]}
                  hint={`As of ${fmtD(session.rd)} (change in the top bar)`}
                />
                <Select
                  label="Status filter for tables"
                  value={stF}
                  onChange={setStF}
                  placeholder="All statuses"
                  options={[
                    {
                      v: 'red',
                      l: 'Red only (Delayed, Over Budget, Late)',
                    },
                    {
                      v: 'yellow',
                      l: 'Yellow only (At Risk, Warning)',
                    },
                    {
                      v: 'green',
                      l: 'Green only (On Track)',
                    },
                  ]}
                />
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                <Btn v="primary" icon="Printer" onClick={doPrint}>
                  Print or save as PDF
                </Btn>
                <Btn icon="Download" onClick={doHTML}>
                  Download report (HTML)
                </Btn>
                <Btn icon="Download" onClick={doCSV} disabled={!R.tables.length}>
                  Export main table (CSV)
                </Btn>
                {can('Reports', 'a') && !ap && (
                  <Btn v="navy" icon="ShieldCheck" onClick={approve}>
                    Approve report
                  </Btn>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>
      {busy ? (
        <div
          className="bg-white border border-line rounded-xl p-10 flex flex-col items-center gap-3 text-sub no-print"
          role="status"
        >
          <div className="w-10 h-10 border-4 border-sky2 border-t-brand rounded-full animate-spin" />
          Generating report…
        </div>
      ) : (
        <article id="report-doc" className="bg-white border border-line rounded-xl p-6 md:p-8 print-area max-w-[1100px] mx-auto">
          <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-4 border-navy pb-4">
            <div className="flex items-center gap-3">
              <LogoMark size={52} />
              <div>
                <div className="font-cond text-2xl font-bold text-navy leading-none">PMS</div>
                <div className="text-xs text-sub">Project Monitoring System</div>
                <div className="text-xs font-semibold text-cst">{TAGLINE}</div>
              </div>
            </div>
            <div className="sm:text-right">
              <h1 className="font-cond text-2xl font-bold text-navy">{meta.name}</h1>
              <div className="text-sm">{C.P.name}</div>
              <div className="text-xs text-sub">
                {C.P.code}
                {'; '}
                {C.P.client}
              </div>
            </div>
          </header>
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm my-4">
            <div>
              <dt className="text-xs text-sub">Reporting period</dt>
              <dd className="font-semibold">{range.label}</dd>
            </div>
            <div>
              <dt className="text-xs text-sub">Date generated</dt>
              <dd className="font-semibold">
                {fmtD(iso(generated))}
                {', '}
                {pad(generated.getHours())}:{pad(generated.getMinutes())}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-sub">Prepared by</dt>
              <dd className="font-semibold">
                {user.name}
                {' ('}
                {roleName})
              </dd>
            </div>
            <div>
              <dt className="text-xs text-sub">Approval</dt>
              <dd className="font-semibold">{ap ? `Approved by ${ap.by}, ${fmtD(ap.date)}` : 'Draft: not yet approved'}</dd>
            </div>
          </dl>
          {C.P.demo && (
            <div className="text-xs rounded border border-orange-200 bg-cstl text-orange-900 px-3 py-1.5 mb-4 flex items-center gap-1.5">
              <Icon n="ShieldCheck" s={14} />
              {DEMO_LABEL}
            </div>
          )}
          <section className="mb-5 break-inside-avoid">
            <h2 className="font-cond text-lg font-bold text-navy mb-1">Summary</h2>
            <p className="text-sm leading-relaxed">{R.summary}</p>
            {stF && (
              <p className="text-xs text-sub mt-1">
                {'Tables filtered to '}
                {ST[stF].label.toLowerCase()}
                {' records only.'}
              </p>
            )}
          </section>
          <section className="mb-5 break-inside-avoid">
            <h2 className="font-cond text-lg font-bold text-navy mb-2">Key indicators</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {R.kpis.map((k) => (
                <div
                  key={k.l}
                  className="border border-line rounded-lg p-2.5"
                  style={{
                    borderLeft: `4px solid ${k.st ? ST[k.st].dot : '#1769AA'}`,
                  }}
                >
                  <div className="text-xs text-sub">{k.l}</div>
                  <div className="font-cond text-lg font-bold leading-tight">{k.v}</div>
                  {k.st && <StatusBadge st={k.st} label={ST[k.st].label === k.v ? void 0 : ST[k.st].label} />}
                </div>
              ))}
            </div>
          </section>
          {R.charts.length > 0 && (
            <section className="mb-5">
              <h2 className="font-cond text-lg font-bold text-navy mb-2">Charts</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {R.charts.map((c) => (
                  <ReportChart key={c.title} c={c} />
                ))}
              </div>
            </section>
          )}
          {R.tables.map((t) => (
            <section key={t.title} className="mb-5">
              <h2 className="font-cond text-lg font-bold text-navy mb-2">
                {t.title} <span className="text-sm font-normal text-sub">({t.rows.length})</span>
              </h2>
              {t.rows.length === 0 ? (
                <p className="text-sm text-sub">No records for this section.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs border border-line">
                    <thead className="bg-pg">
                      <tr>
                        {t.cols.map((c) => (
                          <th key={c.k} scope="col" className="text-left p-1.5 border border-line whitespace-nowrap">
                            {c.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {t.rows.map((r, i) => (
                        <tr key={r.id || r.key || i} className="break-inside-avoid">
                          {t.cols.map((c) => (
                            <td
                              key={c.k}
                              className={`p-1.5 border border-line align-top ${c.num ? 'text-right whitespace-nowrap' : ''}`}
                            >
                              {c.badge
                                ? (() => {
                                    const [s, l] = c.badge(r);
                                    return <StatusBadge st={s} label={l} />;
                                  })()
                                : c.v
                                  ? c.v(r)
                                  : r[c.k] == null || r[c.k] === ''
                                    ? '\u2014'
                                    : String(r[c.k])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
            <section className="break-inside-avoid">
              <h2 className="font-cond text-lg font-bold text-navy mb-1">Major problems</h2>
              {R.problems.length ? (
                <ol className="list-decimal pl-5 text-sm space-y-1">
                  {R.problems.slice(0, 10).map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-sub">No major problems identified for this period.</p>
              )}
            </section>
            <section className="break-inside-avoid">
              <h2 className="font-cond text-lg font-bold text-navy mb-1">Recommendations</h2>
              {R.recs.length ? (
                <ol className="list-decimal pl-5 text-sm space-y-1">
                  {R.recs.slice(0, 8).map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-sub">Continue regular monitoring; no additional action is recommended.</p>
              )}
            </section>
          </div>
          {R.cas.length > 0 && (
            <section className="mb-5">
              <h2 className="font-cond text-lg font-bold text-navy mb-2">Corrective actions</h2>
              <table className="min-w-full text-xs border border-line">
                <thead className="bg-pg">
                  <tr>
                    {['ID', 'Required action', 'Responsible', 'Due', 'Progress', 'Status'].map((h) => (
                      <th key={h} scope="col" className="text-left p-1.5 border border-line">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {R.cas.map((a) => (
                    <tr key={a.id}>
                      <td className="p-1.5 border border-line">{a.id}</td>
                      <td className="p-1.5 border border-line">{a.action}</td>
                      <td className="p-1.5 border border-line">{a.assignee}</td>
                      <td className="p-1.5 border border-line whitespace-nowrap">{fmtD(a.due)}</td>
                      <td className="p-1.5 border border-line">{a.progress}%</td>
                      <td className="p-1.5 border border-line">
                        <StatusBadge st={caSt(a.eff)} label={a.eff} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <footer className="border-t border-line pt-3 mt-6 text-xs text-sub space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 pb-2">
              {['Prepared by', 'Reviewed by', 'Approved by'].map((l, i) => (
                <div key={l}>
                  <div className="border-b border-slate-400 h-8 flex items-end text-ink text-sm">
                    {i === 0 ? user.name : i === 2 && ap ? ap.by : ''}
                  </div>
                  <div className="mt-1">{l}</div>
                </div>
              ))}
            </div>
            <p className="flex gap-1.5">
              <Icon n="ShieldCheck" s={14} className="mt-0.5" />
              <span>
                <b>Disclaimer:</b> {DISCLAIMER}
              </span>
            </p>
            <p>
              Generated by PMS — Project Monitoring System, an academic research prototype. Status legend: green On Track / Within
              Budget / On Schedule; yellow At Risk / Budget Warning / Delivery Risk; red Delayed / Over Budget / Late or Critical;
              gray Not Started.
            </p>
          </footer>
        </article>
      )}
    </div>
  );
}
