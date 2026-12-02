/* PMS — Project Monitoring System. Status engine: schedule, cost and procurement rules, integration, warnings and notifications. */
import { projectCPM } from './cpm/migrate.js';
import { floatErosion } from './cpm/baseline.js';
import { D, MON, RANK, addDays, clamp, diff, fmtD, iso, joinList, num, pct, peso, pl, sum, validDate, worst } from './core';

export function plannedPct(a, rd) {
  if (!validDate(a.ps) || !validDate(a.pf)) return 0;
  if (a.ms) return rd >= a.pf ? 100 : 0;
  if (rd < a.ps) return 0;
  if (rd >= a.pf) return 100;
  return clamp((diff(a.ps, rd) / Math.max(1, diff(a.ps, a.pf))) * 100, 0, 100);
}
export function procStatus(p, rd, act) {
  const qty = num(p.qty),
    qtyDel = num(p.qtyDel);
  const full = !!p.actualDate && qtyDel >= qty && qty > 0;
  const remaining = Math.max(0, +(qty - qtyDel).toFixed(2));
  const rejected = p.inspection === 'Failed' || p.acceptance === 'Rejected';
  const ordered = !!p.poNo;
  const R = [];
  let st = 'green',
    label = 'On Schedule',
    closed = false;
  const up = (s, l, r) => {
    if (RANK[s] > RANK[st]) {
      st = s;
      label = l;
    }
    R.push(r);
  };
  if (rejected) up('red', 'Critical', `Material rejected at inspection${p.inspNote ? ': ' + p.inspNote : ''}`);
  if (full && !rejected) {
    closed = true;
    if (p.actualDate > p.required) {
      st = 'red';
      label = 'Late (Delivered)';
      R.push(`Delivered ${diff(p.required, p.actualDate)} day(s) after the required-on-site date`);
    } else R.push('Delivered on or before the required-on-site date');
  } else if (!full) {
    if (validDate(p.required) && p.required < rd)
      up(
        'red',
        'Late',
        `Required on site ${fmtD(p.required)}; ${qtyDel > 0 ? `${remaining} ${p.unit} still undelivered` : 'not yet delivered'}`,
      );
    if (validDate(p.expected) && act && p.expected > act.ps && num(act.actual) === 0)
      up('red', 'Critical', `Expected ${fmtD(p.expected)}, after the planned start of ${act.name} (${fmtD(act.ps)})`);
    if (validDate(p.expected) && p.expected > p.required)
      up('yellow', 'Delivery Risk', `Expected ${diff(p.required, p.expected)} day(s) after the required-on-site date`);
    else if (validDate(p.expected) && diff(p.expected, p.required) <= 2)
      up('yellow', 'Delivery Risk', 'Expected delivery is close to or equal to the required-on-site date');
    if (!ordered || !validDate(p.expected)) {
      const days = diff(rd, p.required);
      if (days >= 0 && days <= 7) up('yellow', 'Delivery Risk', 'Required within 7 days and delivery is not confirmed');
      else if (days > 7 && days <= 14 && !ordered) up('yellow', 'Delivery Risk', 'Required within 14 days and not yet ordered');
      if (p.longLead && !ordered && num(p.leadDays) > 0) {
        const orderBy = addDays(p.required, -num(p.leadDays));
        if (orderBy <= addDays(rd, 7))
          up('yellow', 'Delivery Risk', `Long-lead item: order by ${fmtD(orderBy)} to meet the required date`);
      }
    }
    if (!R.length)
      R.push(
        ordered
          ? `Confirmed delivery ${fmtD(p.expected)} is safely before the required date`
          : 'Not yet required; procurement in progress',
      );
  }
  let effect = 'No schedule effect';
  if (act && !closed) {
    if (st === 'red')
      effect = p.critical ? `Prevents ${act.id} ${act.name} from starting or continuing` : `May delay ${act.id} ${act.name}`;
    else if (st === 'yellow') effect = `Puts ${act.id} ${act.name} at risk`;
  } else if (act && closed && st === 'red') effect = `Contributed to delay of ${act.id}`;
  const recommend =
    st === 'red'
      ? rejected
        ? 'Return the rejected material and require a compliant replacement with certificates.'
        : label === 'Critical'
          ? 'Confirm expedited delivery or revise the activity sequence.'
          : 'Expedite the outstanding quantity or source from an alternative supplier.'
      : st === 'yellow'
        ? !ordered
          ? 'Complete supplier selection and issue the purchase order this week.'
          : 'Confirm the delivery date in writing with the supplier.'
        : '';
  return {
    st,
    label,
    reasons: R,
    closed,
    full,
    remaining,
    ordered,
    rejected,
    effect,
    recommend,
  };
}
export function schedStatus(a, rd, lp) {
  const planned = plannedPct(a, rd),
    actual = num(a.actual),
    gap = planned - actual;
  const dur = a.ms ? 0 : diff(a.ps, a.pf) + 1;
  const base = {
    planned,
    sv: actual - planned,
    dur,
    remaining: Math.max(0, Math.round(dur * (1 - actual / 100))),
  };
  if (actual >= 100) {
    const late = validDate(a.af) && a.af > a.pf;
    return {
      ...base,
      st: late ? 'red' : 'green',
      label: late ? 'Completed Late' : 'Completed',
      closed: true,
      reasons: late
        ? [`Finished ${diff(a.pf, a.af)} day(s) after the planned finish`]
        : ['Completed on or before the planned finish date'],
    };
  }
  let st = 'green';
  const R = [];
  const up = (s, r) => {
    if (RANK[s] > RANK[st]) st = s;
    R.push(r);
  };
  if (a.pf < rd) up('red', `Planned finish (${fmtD(a.pf)}) has passed at ${actual}% complete`);
  if (gap > 10) up('red', `Actual progress is ${gap.toFixed(1)} points behind planned progress`);
  else if (gap > 5) up('yellow', `Actual progress is ${gap.toFixed(1)} points behind planned progress`);
  const dueIn = diff(rd, a.pf);
  if (dueIn >= 0 && dueIn <= 7 && actual < 90) up('yellow', `Due in ${dueIn} day(s) at only ${actual}% complete`);
  lp.forEach((p) => {
    if (p.closed) return;
    if (p.st === 'red') {
      if (p.critical) up('red', `Critical procurement delay: ${p.item} (${p.label})`);
      else up('yellow', `Linked material problem: ${p.item} (${p.label})`);
    } else if (p.st === 'yellow') up('yellow', `Required material not confirmed: ${p.item}`);
  });
  if (st === 'green' && actual === 0 && a.ps > rd)
    return {
      ...base,
      st: 'gray',
      label: 'Not Started',
      closed: false,
      reasons: ['Planned start date has not yet arrived'],
    };
  return {
    ...base,
    st,
    label: {
      red: 'Delayed',
      yellow: 'At Risk',
      green: 'On Track',
    }[st],
    closed: false,
    reasons: R.length ? R : ['Actual progress is within 5 points of planned progress'],
  };
}
export function costStatusOf(forecast, revised) {
  const ratio = revised > 0 ? forecast / revised : forecast > 0 ? 9 : 0;
  if (ratio <= 0.95)
    return {
      st: 'green',
      label: 'Within Budget',
      ratio,
    };
  if (ratio <= 1)
    return {
      st: 'yellow',
      label: 'Budget Warning',
      ratio,
    };
  return {
    st: 'red',
    label: 'Over Budget',
    ratio,
  };
}
export function caEffective(a, rd) {
  if (['Completed', 'Cancelled'].includes(a.status)) return a.status;
  if (validDate(a.due) && a.due < rd) return 'Overdue';
  return a.status === 'Overdue' ? 'Open' : a.status;
}
export function sCurve(acts, P, rd) {
  const work = acts.filter((a) => !a.ms && validDate(a.ps) && validDate(a.pf));
  if (!work.length || !validDate(P.start)) return [];
  const W = sum(work, (a) => Math.max(1, diff(a.ps, a.pf) + 1));
  const lastPlan = work.reduce((m, a) => (a.pf > m ? a.pf : m), P.finish || P.start);
  const pts2 = [];
  let d = D(P.start);
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  const push = (t) => {
    const planned = sum(work, (a) => plannedPct(a, t) * Math.max(1, diff(a.ps, a.pf) + 1)) / W;
    let actual = null;
    if (t <= rd) {
      actual =
        sum(work, (a) => {
          const w = Math.max(1, diff(a.ps, a.pf) + 1);
          if (!validDate(a.as) || a.as > t) return 0;
          if (validDate(a.af) && a.af <= t) return 100 * w;
          const end = validDate(a.af) ? a.af : rd;
          return num(a.actual) * clamp(diff(a.as, t) / Math.max(1, diff(a.as, end)), 0, 1) * w;
        }) / W;
    }
    pts2.push({
      date: t,
      label: `${MON[D(t).getMonth()]} ${String(D(t).getFullYear()).slice(2)}`,
      planned: +planned.toFixed(1),
      actual: actual == null ? null : +actual.toFixed(1),
    });
  };
  let guard = 0;
  while (iso(d) < lastPlan && guard++ < 60) {
    const t = iso(d);
    if (t > rd && (!pts2.length || pts2[pts2.length - 1].date < rd)) push(rd);
    push(t);
    d = new Date(d.getFullYear(), d.getMonth() + 2, 0);
  }
  if (!pts2.length || pts2[pts2.length - 1].date < rd) push(rd);
  push(lastPlan);
  return pts2.filter((p, i, arr) => i === 0 || p.date !== arr[i - 1].date);
}
export function computeAll(db, pid, rd) {
  const P = db.projects.find((p) => p.id === pid) || db.projects[0];
  if (!P) return null;
  const actsRaw = db.activities.filter((a) => a.pid === P.id);
  const actMap = Object.fromEntries(actsRaw.map((a) => [a.id, a]));
  const procs = db.procurements
    .filter((x) => x.pid === P.id)
    .map((p) => ({
      ...p,
      ...procStatus(p, rd, actMap[p.act]),
    }));
  const procsByAct = {};
  procs.forEach((p) => {
    if (p.act) (procsByAct[p.act] = procsByAct[p.act] || []).push(p);
  });
  const cpmNow = P.calendar ? projectCPM(db, P.id, { dataDate: rd }) : null;
  const cpmPlan = P.calendar ? projectCPM(db, P.id) : null;
  const cpmStale = !!(cpmNow && !cpmNow.ok);
  const cpmErrors = cpmNow ? cpmNow.errors : [];
  const cpm = cpmStale ? P.lastValidCpm || cpmNow : cpmNow;
  const cpmBaseline = (P.baseline && P.baseline.cpm) || null;
  const cpmRes = (cpm && cpm.results) || {};
  const acts = actsRaw
    .map((a) => {
      const r = cpmRes[a.id] || null;
      return {
        ...a,
        ...schedStatus(a, rd, procsByAct[a.id] || []),
        cpm: r,
        isCritical: !!(r && r.isCritical),
        isNearCritical: !!(r && r.isNearCritical),
      };
    })
    .sort((a, b) => (a.ps === b.ps ? (a.wbs < b.wbs ? -1 : 1) : a.ps < b.ps ? -1 : 1));
  const actById = Object.fromEntries(acts.map((a) => [a.id, a]));
  const delayCosts = db.delayCosts.filter((d) => d.pid === P.id);
  const costs = db.costs
    .filter((c) => c.pid === P.id)
    .map((c) => {
      const linkedPOs = procs.filter((p) => p.costId === c.id && p.poNo);
      const poCommitted = sum(
        linkedPOs.filter((p) => !p.invoiced),
        'poAmount',
      );
      const delayApproved = sum(
        delayCosts.filter((d) => d.costId === c.id && d.status === 'Approved'),
        'amount',
      );
      const delayPending = sum(
        delayCosts.filter((d) => d.costId === c.id && d.status === 'Pending'),
        'amount',
      );
      const revised = num(c.orig) + num(c.chg);
      const committed = num(c.baseCommitted) + poCommitted;
      const forecast = num(c.actual) + committed + num(c.etc) + (c.category === 'Contingency' ? 0 : delayApproved);
      const cs = costStatusOf(forecast, revised);
      return {
        ...c,
        revised,
        committed,
        poCommitted,
        linkedPOs,
        delayApproved,
        delayPending,
        forecast,
        variance: revised - forecast,
        st: cs.st,
        label: cs.label,
        ratio: cs.ratio,
        used: revised > 0 ? (num(c.actual) / revised) * 100 : 0,
      };
    });
  const T = {
    contract: num(P.contract),
    budget: num(P.budget),
    original: sum(costs, 'orig'),
    changes: sum(costs, 'chg'),
    revised: sum(costs, 'revised'),
    actual: sum(costs, 'actual'),
    committed: sum(costs, 'committed'),
    forecast: sum(costs, 'forecast'),
    accrued: sum(
      procs.filter((p) => p.poNo && p.actualDate && !p.invoiced && !p.rejected),
      'poAmount',
    ),
    delayApproved: sum(
      delayCosts.filter((d) => d.status === 'Approved'),
      'amount',
    ),
    delayPending: sum(
      delayCosts.filter((d) => d.status === 'Pending'),
      'amount',
    ),
  };
  T.remaining = T.revised - T.actual - T.committed;
  T.etc = T.forecast - T.actual;
  T.variance = T.revised - T.forecast;
  const cont = costs.filter((c) => c.category === 'Contingency');
  T.contingency = sum(cont, 'revised') - sum(cont, 'actual') - sum(cont, 'committed');
  T.usedPct = T.revised > 0 ? (T.actual / T.revised) * 100 : 0;
  const pcs = costStatusOf(T.forecast, T.revised);
  T.st = pcs.st;
  T.label = pcs.label;
  T.ratio = pcs.ratio;
  const work = acts.filter((a) => !a.ms);
  const W = sum(work, (a) => Math.max(1, a.dur));
  const plannedProg = W ? sum(work, (a) => a.planned * Math.max(1, a.dur)) / W : 0;
  const actualProg = W ? sum(work, (a) => num(a.actual) * Math.max(1, a.dur)) / W : 0;
  const active = acts.filter((a) => !a.closed);
  const schedCounts = {
    red: 0,
    yellow: 0,
    green: 0,
    gray: 0,
    done: acts.filter((a) => a.closed).length,
  };
  active.forEach((a) => {
    schedCounts[a.st] = (schedCounts[a.st] || 0) + 1;
  });
  const schedSt = worst(active.map((a) => (a.st === 'gray' ? 'green' : a.st)));
  const costSt = worst([T.st, ...costs.map((c) => c.st)]);
  const procActive = procs.filter((p) => !p.closed);
  const procSt = worst(procActive.map((p) => p.st));
  const overallSt = worst([schedSt, costSt, procSt]);
  const nRedA = schedCounts.red || 0,
    nYelA = schedCounts.yellow || 0;
  const nRedC = costs.filter((c) => c.st === 'red').length,
    nYelC = costs.filter((c) => c.st === 'yellow').length;
  const nRedP = procActive.filter((p) => p.st === 'red').length,
    nYelP = procActive.filter((p) => p.st === 'yellow').length;
  const causes = [];
  if (overallSt === 'red') {
    if (nRedA) causes.push(`${pl(nRedA, 'delayed activity', 'delayed activities')}`);
    if (nRedC) causes.push(`${pl(nRedC, 'over-budget cost item')}`);
    if (T.st === 'red') causes.push('a project forecast above the revised budget');
    if (nRedP) causes.push(`${pl(nRedP, 'late or critical material delivery', 'late or critical material deliveries')}`);
  } else if (overallSt === 'yellow') {
    if (nYelA) causes.push(`${pl(nYelA, 'at-risk activity', 'at-risk activities')}`);
    if (nYelC) causes.push(`${pl(nYelC, 'cost item', 'cost items')} near the budget limit`);
    if (nYelP) causes.push(`${pl(nYelP, 'delivery risk', 'delivery risks')}`);
  }
  const overallLabel =
    overallSt === 'red'
      ? schedSt === 'red'
        ? 'Delayed'
        : costSt === 'red'
          ? 'Over Budget'
          : 'Critical'
      : overallSt === 'yellow'
        ? 'At Risk'
        : 'On Track';
  const modules = [
    schedSt === overallSt && 'Schedule',
    costSt === overallSt && 'Cost',
    procSt === overallSt && 'Procurement',
  ].filter(Boolean);
  const overallText =
    overallSt === 'green'
      ? 'Overall Status: On Track \u2014 schedule, cost and procurement are within acceptable limits.'
      : `Overall Status: ${overallLabel} \u2014 caused by ${joinList(causes)}.`;
  const risks = db.risks.filter((r) => r.pid === P.id);
  const actions = db.actions
    .filter((a) => a.pid === P.id)
    .map((a) => ({
      ...a,
      eff: caEffective(a, rd),
    }));
  const documents = db.documents.filter((d) => d.pid === P.id);
  const milestones = acts.filter((a) => a.ms);
  const nextMs = milestones.filter((m) => num(m.actual) < 100).sort((a, b) => (a.pf < b.pf ? -1 : 1))[0] || null;
  const C = {
    P,
    rd,
    cpm,
    cpmPlan,
    cpmStale,
    cpmErrors,
    cpmBaseline,
    erosion: cpm && cpm.ok ? floatErosion(cpmBaseline, cpm) : {},
    forecastFinish: cpm && cpm.ok ? cpm.finishDate : null,
    baselineFinish: cpmBaseline ? cpmBaseline.finishDate : null,
    acts,
    actById,
    procs,
    costs,
    costById: Object.fromEntries(costs.map((c) => [c.id, c])),
    procById: Object.fromEntries(procs.map((p) => [p.id, p])),
    delayCosts,
    T,
    risks,
    actions,
    documents,
    milestones,
    nextMs,
    plannedProg,
    actualProg,
    sv: actualProg - plannedProg,
    schedCounts,
    schedSt,
    costSt,
    procSt,
    overallSt,
    overallLabel,
    overallText,
    causeModules: modules,
    procActive,
  };
  C.warnings = buildWarnings(C);
  C.notifs = buildNotifs(C, db);
  return C;
}
export function buildWarnings(C) {
  const W = [];
  C.procs.forEach((p) => {
    if (p.closed) return;
    const a = C.actById[p.act];
    if (a && validDate(p.expected) && !p.full && p.expected > a.ps && num(a.actual) === 0) {
      W.push({
        key: `w-ps-${p.id}`,
        st: 'red',
        module: 'Procurement',
        ref: {
          type: 'proc',
          id: p.id,
        },
        title: `${p.item} is expected after the planned start of ${a.name}.`,
        detail: `Required on site ${fmtD(p.required)}; expected ${fmtD(p.expected)}; activity planned start ${fmtD(a.ps)}.`,
        recommend: 'Confirm expedited delivery or revise the activity sequence.',
        related: [p.id, a.id],
      });
    } else if (p.st === 'red') {
      W.push({
        key: `w-pl-${p.id}`,
        st: 'red',
        module: 'Procurement',
        ref: {
          type: 'proc',
          id: p.id,
        },
        title: `${p.item}: ${p.label.toLowerCase()}.`,
        detail: p.reasons[0],
        recommend: p.recommend,
        related: [p.id, a ? a.id : ''],
      });
    }
  });
  C.costs.forEach((c) => {
    if (c.st === 'red')
      W.push({
        key: `w-c-${c.id}`,
        st: 'red',
        module: 'Cost',
        ref: {
          type: 'cost',
          id: c.id,
        },
        title: `${c.desc}: forecast cost exceeds the revised budget by ${peso(-c.variance)}.`,
        detail: `Revised budget ${peso(c.revised)}; actual ${peso(c.actual)}; committed ${peso(c.committed)}; forecast ${peso(c.forecast)}.`,
        recommend: 'Review linked purchase orders and remaining quantities; request a contingency transfer if justified.',
        related: [c.id],
      });
  });
  C.acts.forEach((a) => {
    if (!a.closed && a.st === 'red' && a.isCritical)
      W.push({
        key: `w-a-${a.id}`,
        st: 'red',
        module: 'Schedule',
        ref: {
          type: 'act',
          id: a.id,
        },
        title: `Critical activity delayed: ${a.name}.`,
        detail: a.reasons.join('; '),
        recommend: 'Assign a recovery action and review the effect on successor activities.',
        related: [a.id],
      });
  });
  return W;
}
export function buildNotifs(C, db) {
  const N = [];
  const rd = C.rd;
  let i = 0;
  const base = Date.parse(rd + 'T08:30');
  const add = (key, sev, icon, msg, module, record, ref) =>
    N.push({
      key,
      sev,
      icon,
      msg,
      module,
      record,
      ref,
      ts: base - i++ * 23 * 6e4,
    });
  C.acts.forEach((a) => {
    if (a.closed) return;
    if (a.st === 'red')
      add(`n-ar-${a.id}`, 'critical', 'CircleX', `${a.name} is delayed: ${a.reasons[0]}.`, 'Schedule', a.id, {
        type: 'act',
        id: a.id,
      });
    else if (a.st === 'yellow')
      add(`n-ay-${a.id}`, 'warning', 'TriangleAlert', `${a.name} is at risk: ${a.reasons[0]}.`, 'Schedule', a.id, {
        type: 'act',
        id: a.id,
      });
  });
  C.milestones.forEach((m) => {
    if (num(m.actual) < 100 && diff(rd, m.pf) >= 0 && diff(rd, m.pf) <= 75)
      add(`n-ms-${m.id}`, 'info', 'Milestone', `Upcoming milestone: ${m.name} on ${fmtD(m.pf)}.`, 'Schedule', m.id, {
        type: 'act',
        id: m.id,
      });
  });
  C.costs.forEach((c) => {
    if (c.st === 'red')
      add(
        `n-cr-${c.id}`,
        'critical',
        'TrendingUp',
        `Over-budget forecast: ${c.desc} exceeds its revised budget by ${peso(-c.variance)}.`,
        'Cost',
        c.id,
        {
          type: 'cost',
          id: c.id,
        },
      );
    else if (c.st === 'yellow')
      add(
        `n-cy-${c.id}`,
        'warning',
        'WalletCards',
        `Budget warning: ${c.desc} forecast is ${pct(c.ratio * 100, 1)} of the revised budget.`,
        'Cost',
        c.id,
        {
          type: 'cost',
          id: c.id,
        },
      );
  });
  C.procs.forEach((p) => {
    if (p.awaitingApproval)
      add(`n-pa-${p.id}`, 'warning', 'ReceiptText', `Purchase order for ${p.item} is awaiting approval.`, 'Procurement', p.id, {
        type: 'proc',
        id: p.id,
      });
    if (!p.ordered && !p.closed && diff(rd, p.required) <= 30 && diff(rd, p.required) >= 0)
      add(
        `n-po-${p.id}`,
        'warning',
        'ShoppingCart',
        `Required material not yet ordered: ${p.item} (needed ${fmtD(p.required)}).`,
        'Procurement',
        p.id,
        {
          type: 'proc',
          id: p.id,
        },
      );
    if (p.ordered && !p.full && !p.rejected && validDate(p.expected) && diff(rd, p.expected) >= 0 && diff(rd, p.expected) <= 7)
      add(
        `n-pe-${p.id}`,
        'info',
        'Truck',
        `Expected delivery approaching: ${p.item} on ${fmtD(p.expected)}.`,
        'Procurement',
        p.id,
        {
          type: 'proc',
          id: p.id,
        },
      );
    if (p.rejected)
      add(
        `n-pj-${p.id}`,
        'critical',
        'CircleX',
        `Material rejected: ${p.item}. ${p.inspNote || ''}`.trim(),
        'Procurement',
        p.id,
        {
          type: 'proc',
          id: p.id,
        },
      );
    else if (!p.closed && p.st === 'red')
      add(`n-pl-${p.id}`, 'critical', 'Truck', `Late delivery: ${p.item}. ${p.reasons[0]}.`, 'Procurement', p.id, {
        type: 'proc',
        id: p.id,
      });
  });
  C.risks.forEach((r) => {
    if (['Open', 'In Progress'].includes(r.status) && ['Critical', 'High'].includes(r.priority) && r.type === 'Issue')
      add(
        `n-ri-${r.id}`,
        r.priority === 'Critical' ? 'critical' : 'warning',
        'Flag',
        `Open ${r.priority.toLowerCase()} issue: ${r.title}.`,
        'Risks and Issues',
        r.id,
        {
          type: 'risk',
          id: r.id,
        },
      );
  });
  C.actions.forEach((a) => {
    if (a.eff === 'Overdue')
      add(`n-co-${a.id}`, 'critical', 'Clock', `Overdue corrective action ${a.id}: ${a.action}`, 'Corrective Actions', a.id, {
        type: 'ca',
        id: a.id,
      });
    else if (!['Completed', 'Cancelled'].includes(a.eff) && diff(rd, a.due) >= 0 && diff(rd, a.due) <= 3)
      add(
        `n-cd-${a.id}`,
        'warning',
        'Clock',
        `Corrective action ${a.id} is due ${fmtD(a.due)}: ${a.action}`,
        'Corrective Actions',
        a.id,
        {
          type: 'ca',
          id: a.id,
        },
      );
  });
  C.documents.forEach((d) => {
    if (d.review === 'Pending Review')
      add(`n-dr-${d.id}`, 'info', 'FileText', `Document awaiting review: ${d.name}.`, 'Documents', d.id, {
        type: 'doc',
        id: d.id,
      });
  });
  (db.customNotifs || []).filter((n) => n.pid === C.P.id).forEach((n) => N.push(n));
  return N.map((n) => ({
    ...n,
    read: !!(db.notifRead || {})[n.key],
  })).sort((a, b) => b.ts - a.ts);
}
