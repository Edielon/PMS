/* PMS — Project Monitoring System. Cost module: register, cost item panel, cost recording, delay-cost approvals. */
import { NotYet, NotYetButton } from '../components/NotYet';
import { useEffect, useState } from 'react';
import * as RC from 'recharts';
import { COST_CATS, ST, fmtD, nextId, num, pct, peso, pesoM, pesoSigned, sum, toCSV, validDate } from '../lib/core';
import {
  Btn,
  CHART_COLORS,
  Card,
  ChartBox,
  DL,
  Empty,
  FilterSelect,
  FormModal,
  Icon,
  Modal,
  Notice,
  PageHead,
  SearchBox,
  StatusBadge,
  Table,
  Toolbar,
  tickStyle,
  tipStyle,
  useApp,
} from '../components/ui';
import { RecLink, byCategory, monthlyCost, recordName } from './Dashboard';

export const TXN_TYPES = [
  'Actual cost',
  'Actual cost against commitment',
  'Committed cost',
  'Approved change',
  'Estimate to complete update',
];
export function invoiceProc(ctx, C, p, invNo, amount) {
  const { update, log, toast, user, rd } = ctx;
  if (p.invoiced) {
    toast('error', `An invoice has already been recorded for ${p.poNo}. PMS prevents recording it twice.`);
    return false;
  }
  if (!p.costId || !C.costById[p.costId]) {
    toast('error', 'Link this procurement item to a cost code before recording the invoice.');
    return false;
  }
  const amt = num(amount) || num(p.poAmount);
  update((d) => {
    const x = d.procurements.find((y) => y.id === p.id);
    x.invoiced = true;
    x.payment = 'Invoiced';
    x.invoiceNo = invNo;
    if (x.stage < 9) x.stage = 9;
    const c = d.costs.find((y) => y.id === p.costId);
    c.actual = num(c.actual) + amt;
    if (amt < num(p.poAmount)) c.etc = Math.max(0, num(c.etc));
    c.history.push({
      id: `${c.id}-H${Date.now()}`,
      date: rd,
      type: 'Invoice (converted from PO)',
      amount: amt,
      ref: invNo || p.poNo,
      by: user.name,
      note: `${p.poNo} ${p.item}: committed cost converted to actual cost`,
    });
  });
  log(
    'Committed cost converted to actual',
    'Cost',
    p.costId,
    `Committed ${peso(p.poAmount)}`,
    `Actual +${peso(amt)} (${invNo || p.poNo})`,
  );
  toast('success', `Invoice recorded. ${peso(amt)} moved from committed to actual cost on ${C.costById[p.costId].code}.`);
  return true;
}
export function CostPage() {
  const { C, db, update, guard, toast, confirm, log, user, intent, clearIntent, nav, openCA, can, saveFile } = useApp();
  const [sel, setSel] = useState(null);
  const [record, setRecord] = useState(null);
  const [form, setForm] = useState(null);
  const [q, setQ] = useState('');
  const [fCat, setFCat] = useState('');
  const [fSt, setFSt] = useState('');
  const [review, setReview] = useState(null);
  useEffect(() => {
    if (!intent) return;
    if (intent.open) setSel(intent.open);
    if (intent.action === 'record') startRecord('');
    clearIntent();
  }, [intent]);
  if (!C) return null;
  const T = C.T;
  function startRecord(costId) {
    if (!guard('Cost', 'c')) return;
    setRecord({
      costId,
    });
  }
  const startAdd = () => {
    if (!guard('Cost', 'c')) return;
    setForm({
      mode: 'add',
      init: {
        code: '',
        category: 'Materials',
        desc: '',
        vendor: '',
        act: '',
        orig: '',
        chg: 0,
        baseCommitted: 0,
        actual: 0,
        etc: '',
        payment: 'Unpaid',
        notes: '',
      },
    });
  };
  const saveItem = (v) => {
    const isNew = form.mode === 'add';
    const finalId = isNew ? nextId(db.costs, 'C-', 3) : form.id;
    update((d) => {
      const data = {
        code: v.code,
        category: v.category,
        desc: v.desc,
        vendor: v.vendor || '',
        act: v.act || '',
        orig: num(v.orig),
        etc: num(v.etc),
        payment: v.payment,
        notes: v.notes || '',
      };
      if (isNew)
        d.costs.push({
          id: finalId,
          pid: C.P.id,
          chg: 0,
          baseCommitted: num(v.baseCommitted),
          actual: num(v.actual),
          ref: '',
          date: C.rd,
          history: [
            {
              id: `${finalId}-H0`,
              date: C.rd,
              type: 'Budget created',
              amount: num(v.orig),
              ref: 'Budget',
              by: user.name,
              note: 'Budget item created',
            },
          ],
          attachments: [],
          ...data,
        });
      else
        Object.assign(
          d.costs.find((c) => c.id === finalId),
          data,
        );
    });
    log(
      isNew ? 'Budget item added' : 'Budget item edited',
      'Cost',
      `${v.code}`,
      isNew ? '\u2014' : peso(C.costById[finalId].orig),
      peso(v.orig),
    );
    toast('success', `${isNew ? 'Added' : 'Saved'} budget item ${v.code}.`);
    setForm(null);
  };
  const decideDelay = async (dc, approve) => {
    if (!guard('Cost', 'a')) return;
    if (
      !(await confirm({
        title: `${approve ? 'Approve' : 'Reject'} delay cost ${dc.id}?`,
        message: approve
          ? `${peso(dc.amount)} will be added to the forecast of ${C.costById[dc.costId] ? C.costById[dc.costId].desc : dc.costId}.`
          : 'The amount will not be added to the forecast.',
        ok: approve ? 'Approve delay cost' : 'Reject delay cost',
        danger: !approve,
      }))
    )
      return;
    update((d) => {
      d.delayCosts.find((x) => x.id === dc.id).status = approve ? 'Approved' : 'Rejected';
    });
    log(approve ? 'Delay cost approved' : 'Delay cost rejected', 'Cost', dc.id, 'Pending', approve ? 'Approved' : 'Rejected');
    toast('success', approve ? `Delay cost approved. Forecast increased by ${peso(dc.amount)}.` : 'Delay cost rejected.');
  };
  const rows = C.costs.filter(
    (c) =>
      (!fCat || c.category === fCat) &&
      (!fSt || c.st === fSt) &&
      (!q || `${c.code} ${c.desc} ${c.vendor} ${c.act} ${c.category}`.toLowerCase().includes(q.toLowerCase())),
  );
  const warn = C.costs.filter((c) => c.st === 'red');
  const cats = byCategory(C);
  const monthly = monthlyCost(C);
  const exportCSV = () =>
    saveFile(
      `PMS_cost_register_${C.P.code}.csv`,
      toCSV(rows, [
        {
          k: 'code',
          label: 'Cost code',
        },
        {
          k: 'category',
          label: 'Category',
        },
        {
          k: 'desc',
          label: 'Description',
        },
        {
          k: 'revised',
          label: 'Revised budget',
        },
        {
          k: 'committed',
          label: 'Committed',
        },
        {
          k: 'actual',
          label: 'Actual',
        },
        {
          k: 'forecast',
          label: 'Forecast',
        },
        {
          k: 'variance',
          label: 'Variance',
        },
        {
          k: 'label',
          label: 'Status',
        },
      ]),
    );
  const stat = (label, value, s, hint) => (
    <div className="bg-white border border-line rounded-lg p-3 min-w-0" title={hint}>
      <div className="text-xs text-sub">{label}</div>
      <div className="font-cond text-lg font-bold text-ink truncate">{value}</div>
      {s && <StatusBadge st={s.st} label={s.label} />}
    </div>
  );
  return (
    <div>
      <PageHead
        icon="PhilippinePeso"
        title="Cost monitoring"
        desc="Budget, actual, committed and forecast cost by cost code. Purchase orders add to committed cost automatically; invoices convert commitments to actual cost."
        actions={
          <>
            <Btn icon="Download" onClick={exportCSV}>
              Export CSV
            </Btn>
            <Btn
              icon="Printer"
              onClick={() =>
                nav('reports', {
                  type: 'cost',
                })
              }
            >
              Generate cost report
            </Btn>
            <Btn icon="Plus" onClick={startAdd}>
              Add budget item
            </Btn>
            <Btn v="primary" icon="ReceiptText" onClick={() => startRecord('')}>
              Record cost
            </Btn>
          </>
        }
      />
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2 mb-4">
        {stat('Contract amount', peso(T.contract))}
        {stat('Original budget', peso(T.original))}
        {stat('Approved changes', pesoSigned(T.changes))}
        {stat('Revised budget', peso(T.revised), null, 'Approved project budget including approved changes')}
        {stat('Actual cost', peso(T.actual))}
        {stat('Committed cost', peso(T.committed))}
        {stat('Accrued cost', peso(T.accrued), null, 'Delivered and accepted materials awaiting invoice')}
        {stat('Remaining budget', peso(T.remaining), null, 'Revised budget minus actual and committed cost')}
        {stat('Forecast at completion', peso(T.forecast), {
          st: T.st,
          label: T.label,
        })}
        {stat('Estimated cost to complete', peso(T.etc))}
        {stat('Cost variance', pesoSigned(T.variance), {
          st: T.variance < 0 ? 'red' : 'green',
          label: T.variance < 0 ? 'Over Budget' : 'Within Budget',
        })}
        {stat('Contingency balance', peso(T.contingency))}
        {stat('Budget used', pct(T.usedPct, 1))}
        {stat(
          'Delay costs',
          `${peso(T.delayApproved)}`,
          T.delayPending
            ? {
                st: 'yellow',
                label: `${peso(T.delayPending)} pending`,
              }
            : null,
        )}
      </div>
      {warn.length > 0 && (
        <div className="space-y-2 mb-4">
          {warn.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border-2 border-red-200 bg-red-50 p-3 flex flex-col md:flex-row md:items-center gap-3"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <StatusBadge st="red" label="Over Budget" />
                  <span className="font-semibold">
                    {c.code} {c.desc}
                  </span>
                </div>
                <div className="text-sm mt-1 font-semibold text-red-900">
                  {'Forecast cost exceeds the revised budget by '}
                  {peso(-c.variance)}.
                </div>
                <div className="text-xs text-slate-700">
                  {'Revised budget '}
                  {peso(c.revised)}
                  {'; actual '}
                  {peso(c.actual)}
                  {'; committed '}
                  {peso(c.committed)}
                  {'; forecast '}
                  {peso(c.forecast)}
                  {'; forecast variance '}
                  {peso(c.variance)}.
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" icon="Package" onClick={() => setReview(c.id)}>
                  Review linked procurement
                </Btn>
                <Btn size="sm" icon="Eye" onClick={() => setSel(c.id)}>
                  Details
                </Btn>
                <Btn
                  size="sm"
                  v="orange"
                  icon="Wrench"
                  onClick={() =>
                    openCA({
                      source: 'Cost',
                      related: c.id,
                      alert: `Forecast cost exceeds the revised budget by ${peso(-c.variance)}.`,
                      problem: `${c.desc} over budget.`,
                      action:
                        'Review remaining quantities and linked purchase orders; prepare a contingency transfer request if justified.',
                      priority: 'High',
                    })
                  }
                >
                  Create corrective action
                </Btn>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <ChartBox
          title="Budget versus actual, committed and forecast"
          icon="BarChart3"
          height={290}
          summary={`Forecast ${peso(T.forecast)} against revised budget ${peso(T.revised)}.`}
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
                <RC.Bar dataKey="forecast" name="Forecast" fill={CHART_COLORS.light} />
              </RC.BarChart>
            </RC.ResponsiveContainer>
          )}
        />
        <ChartBox
          title="Monthly and cumulative actual cost"
          icon="TrendingUp"
          height={290}
          summary={`Cumulative actual cost ${peso(monthly.length ? monthly[monthly.length - 1].cumulative : 0)}.`}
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
                <RC.Bar yAxisId="l" dataKey="amount" name="Monthly" fill={CHART_COLORS.blue} />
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
      </div>
      <Card title="Cost register" icon="WalletCards" className="mb-4" desc={`${rows.length} of ${C.costs.length} cost items`}>
        <Toolbar>
          <SearchBox
            value={q}
            onChange={setQ}
            placeholder="Search code, description, vendor"
            label="Search cost items"
            className="w-full sm:w-72"
          />
          <FilterSelect label="Category" value={fCat} onChange={setFCat} options={COST_CATS} />
          <FilterSelect
            label="Status"
            value={fSt}
            onChange={setFSt}
            options={[
              {
                v: 'green',
                l: 'Within Budget',
              },
              {
                v: 'yellow',
                l: 'Budget Warning',
              },
              {
                v: 'red',
                l: 'Over Budget',
              },
            ]}
          />
        </Toolbar>
        <Table
          caption="Cost register"
          rows={rows}
          onRow={(c) => setSel(c.id)}
          cols={[
            {
              k: 'code',
              label: 'Cost code',
              render: (c) => <span className="font-semibold">{c.code}</span>,
            },
            {
              k: 'category',
              label: 'Category',
            },
            {
              k: 'desc',
              label: 'Description',
              tdCls: 'min-w-[220px]',
            },
            {
              k: 'act',
              label: 'Activity',
              render: (c) => c.act || '\u2014',
            },
            {
              k: 'revised',
              label: 'Revised budget',
              render: (c) => peso(c.revised),
              tdCls: 'text-right whitespace-nowrap',
            },
            {
              k: 'committed',
              label: 'Committed',
              render: (c) => peso(c.committed),
              tdCls: 'text-right whitespace-nowrap',
            },
            {
              k: 'actual',
              label: 'Actual',
              render: (c) => peso(c.actual),
              tdCls: 'text-right whitespace-nowrap',
            },
            {
              k: 'forecast',
              label: 'Forecast',
              render: (c) => peso(c.forecast),
              tdCls: 'text-right whitespace-nowrap',
            },
            {
              k: 'variance',
              label: 'Variance',
              render: (c) => <span className={c.variance < 0 ? 'text-red-700 font-semibold' : ''}>{pesoSigned(c.variance)}</span>,
              tdCls: 'text-right whitespace-nowrap',
            },
            {
              k: 'st',
              label: 'Status',
              render: (c) => (
                <StatusBadge st={c.st} label={c.label} title={`Forecast is ${pct(c.ratio * 100, 1)} of revised budget`} />
              ),
              sort: (c) => -c.ratio,
            },
          ]}
        />
        <div className="mt-2 text-xs text-sub flex flex-wrap gap-4">
          <span>
            {'Totals: revised '}
            {peso(sum(rows, 'revised'))}
          </span>
          <span>
            {'committed '}
            {peso(sum(rows, 'committed'))}
          </span>
          <span>
            {'actual '}
            {peso(sum(rows, 'actual'))}
          </span>
          <span>
            {'forecast '}
            {peso(sum(rows, 'forecast'))}
          </span>
        </div>
      </Card>
      <Card
        title="Delay-related costs"
        icon="Clock"
        desc="Cost effects of delayed activities. Approved amounts update the forecast."
      >
        <Table
          rows={C.delayCosts}
          empty="No delay costs recorded. Record them from a delayed activity in the Schedule module."
          cols={[
            {
              k: 'id',
              label: 'ID',
            },
            {
              k: 'act',
              label: 'Activity',
              render: (d) => (
                <RecLink
                  refObj={{
                    type: 'act',
                    id: d.act,
                  }}
                >
                  {recordName(C, d.act)}
                </RecLink>
              ),
              tdCls: 'min-w-[200px]',
            },
            {
              k: 'type',
              label: 'Type',
            },
            {
              k: 'costId',
              label: 'Cost item',
              render: (d) => (C.costById[d.costId] ? C.costById[d.costId].code : d.costId),
            },
            {
              k: 'amount',
              label: 'Amount',
              render: (d) => peso(d.amount),
            },
            {
              k: 'note',
              label: 'Basis',
              tdCls: 'min-w-[200px] text-sub',
            },
            {
              k: 'status',
              label: 'Status',
              render: (d) => (
                <StatusBadge
                  st={d.status === 'Approved' ? 'green' : d.status === 'Rejected' ? 'gray' : 'yellow'}
                  label={d.status}
                />
              ),
            },
            {
              k: 'x',
              label: 'Actions',
              nosort: true,
              render: (d) =>
                d.status === 'Pending' && can('Cost', 'a') ? (
                  <div className="flex gap-1">
                    <Btn size="sm" icon="CircleCheck" onClick={() => decideDelay(d, true)}>
                      Approve
                    </Btn>
                    <Btn size="sm" v="danger" onClick={() => decideDelay(d, false)}>
                      Reject
                    </Btn>
                  </div>
                ) : (
                  '\u2014'
                ),
            },
          ]}
        />
      </Card>
      {sel && C.costById[sel] && (
        <CostPanel
          id={sel}
          onClose={() => setSel(null)}
          onRecord={(id) => startRecord(id)}
          onEdit={(c) => {
            if (!guard('Cost', 'e')) return;
            setForm({
              mode: 'edit',
              id: c.id,
              init: {
                code: c.code,
                category: c.category,
                desc: c.desc,
                vendor: c.vendor,
                act: c.act,
                orig: c.orig,
                etc: c.etc,
                payment: c.payment,
                notes: c.notes,
              },
            });
          }}
          onReview={() => setReview(sel)}
        />
      )}
      {record && <RecordCostModal C={C} initCost={record.costId} onClose={() => setRecord(null)} />}
      <FormModal
        open={!!form}
        onClose={() => setForm(null)}
        title={form ? (form.mode === 'add' ? 'Add budget item' : `Edit ${form.init.code}`) : ''}
        icon="WalletCards"
        initial={form ? form.init : {}}
        submitLabel={form && form.mode === 'add' ? 'Add budget item' : 'Save changes'}
        onSubmit={saveItem}
        validate={(v) =>
          form && form.mode === 'add' && C.costs.some((c) => c.code.toLowerCase() === String(v.code || '').toLowerCase())
            ? {
                code: 'This cost code already exists in the project. Use a unique code.',
              }
            : {}
        }
        fields={[
          {
            k: 'code',
            label: 'Cost code',
            req: true,
            placeholder: 'e.g. MAT-06',
          },
          {
            k: 'category',
            label: 'Cost category',
            type: 'select',
            req: true,
            options: COST_CATS,
          },
          {
            k: 'desc',
            label: 'Description',
            req: true,
            full: true,
          },
          {
            k: 'vendor',
            label: 'Vendor or payee',
          },
          {
            k: 'act',
            label: 'Linked activity',
            type: 'select',
            placeholder: 'None',
            options: C.acts.map((a) => ({
              v: a.id,
              l: `${a.id} ${a.name}`,
            })),
          },
          {
            k: 'orig',
            label: 'Original budget',
            type: 'peso',
            req: true,
            min: 0,
          },
          {
            k: 'etc',
            label: 'Estimate to complete (uncommitted)',
            type: 'peso',
            min: 0,
            hint: 'Remaining cost not yet committed.',
          },
          ...(form && form.mode === 'add'
            ? [
                {
                  k: 'baseCommitted',
                  label: 'Opening committed cost',
                  type: 'peso',
                  min: 0,
                },
                {
                  k: 'actual',
                  label: 'Opening actual cost',
                  type: 'peso',
                  min: 0,
                },
              ]
            : []),
          {
            k: 'payment',
            label: 'Payment status',
            type: 'select',
            options: ['Unpaid', 'Partially paid', 'Paid', 'Not applicable'],
          },
          {
            k: 'notes',
            label: 'Notes',
            type: 'textarea',
          },
        ]}
      />
      <Modal
        open={!!review}
        onClose={() => setReview(null)}
        title={review && C.costById[review] ? `Procurement linked to ${C.costById[review].code}` : ''}
        icon="Package"
        size="lg"
      >
        {review &&
          C.costById[review] &&
          (() => {
            const items = C.procs.filter((p) => p.costId === review);
            return items.length ? (
              <Table
                rows={items}
                onRow={(p) => {
                  setReview(null);
                  nav('procurement', {
                    open: p.id,
                  });
                }}
                cols={[
                  {
                    k: 'id',
                    label: 'ID',
                  },
                  {
                    k: 'item',
                    label: 'Item',
                    tdCls: 'min-w-[200px]',
                  },
                  {
                    k: 'poNo',
                    label: 'PO',
                  },
                  {
                    k: 'poAmount',
                    label: 'PO amount',
                    render: (p) => (p.poNo ? peso(p.poAmount) : '\u2014'),
                  },
                  {
                    k: 'inv',
                    label: 'Cost effect',
                    render: (p) => (!p.poNo ? 'Not yet committed' : p.invoiced ? 'In actual cost' : 'In committed cost'),
                  },
                  {
                    k: 'st',
                    label: 'Status',
                    render: (p) => <StatusBadge st={p.st} label={p.label} />,
                  },
                ]}
              />
            ) : (
              <Empty icon="Package" title="No linked procurement items" />
            );
          })()}
      </Modal>
    </div>
  );
}
export function CostPanel({ id, onClose, onRecord, onEdit, onReview }) {
  const ctx = useApp();
  const { C, update, guard, toast, confirm, log, can, nav } = ctx;
  const c = C.costById[id];
  if (!c) return null;
  const attach = (f) => {
    if (!f) return;
    if (!guard('Cost', 'e')) return;
    update((d) => {
      d.costs
        .find((x) => x.id === id)
        .attachments.push({
          name: f.name,
          size: Math.round(f.size / 1024),
          date: C.rd,
        });
    });
    log('Invoice or receipt attached', 'Cost', c.code, '\u2014', f.name);
    toast('success', `Attached ${f.name} (simulated upload; file content is not stored).`);
  };
  const del = async () => {
    if (!guard('Cost', 'd')) return;
    if (c.linkedPOs.length) {
      toast('error', `${c.code} has linked purchase orders. Re-link them to another cost code before deleting.`);
      return;
    }
    if (
      !(await confirm({
        title: `Delete ${c.code}?`,
        message: `Delete the budget item "${c.desc}" and its history? This cannot be undone.`,
        ok: 'Delete budget item',
        danger: true,
      }))
    )
      return;
    update((d) => {
      d.costs = d.costs.filter((x) => x.id !== id);
    });
    log('Budget item deleted', 'Cost', c.code, peso(c.revised), '\u2014');
    toast('success', `${c.code} deleted.`);
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={`${c.code} ${c.desc}`}
      icon="WalletCards"
      subtitle={`${c.category}; ${c.vendor || 'no vendor'}`}
      footer={
        <>
          {can('Cost', 'd') && (
            <Btn v="danger" icon="Trash2" onClick={del}>
              Delete
            </Btn>
          )}
          <Btn icon="Package" onClick={onReview}>
            Linked procurement
          </Btn>
          <Btn icon="Pencil" onClick={() => onEdit(c)}>
            Edit budget item
          </Btn>
          <Btn v="primary" icon="ReceiptText" onClick={() => onRecord(c.id)}>
            Record transaction
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div
            className="rounded-lg border p-3 flex flex-wrap items-center gap-3"
            style={{
              borderColor: ST[c.st].bd,
              background: ST[c.st].bg,
            }}
          >
            <StatusBadge st={c.st} label={c.label} size="lg" />
            <span className="text-sm">
              {'Forecast '}
              {peso(c.forecast)}
              {' is '}
              {pct(c.ratio * 100, 1)}
              {' of the revised budget '}
              {peso(c.revised)}
              {'. '}
              {c.st === 'red'
                ? `Forecast cost exceeds the revised budget by ${peso(-c.variance)}.`
                : `Variance ${pesoSigned(c.variance)}.`}
            </span>
          </div>
          <DL
            items={[
              ['Cost code', c.code],
              ['Cost category', c.category],
              ['Vendor or payee', c.vendor],
              [
                'Linked activity',
                c.act ? (
                  <RecLink
                    refObj={{
                      type: 'act',
                      id: c.act,
                    }}
                  >
                    {recordName(C, c.act)}
                  </RecLink>
                ) : (
                  'None'
                ),
              ],
              ['Original budget', peso(c.orig)],
              ['Approved changes', pesoSigned(c.chg)],
              ['Revised budget', peso(c.revised)],
              ['Committed cost', `${peso(c.committed)} (POs ${peso(c.poCommitted)})`],
              ['Actual cost', peso(c.actual)],
              ['Estimate to complete', peso(c.etc)],
              ['Approved delay cost', peso(c.delayApproved)],
              ['Pending delay cost', peso(c.delayPending)],
              ['Forecast at completion', peso(c.forecast)],
              ['Cost variance', pesoSigned(c.variance)],
              ['Budget used', pct(c.used, 1)],
              ['Payment status', c.payment],
              ['Invoice or reference no.', c.history.length ? c.history[c.history.length - 1].ref : c.ref],
              ['Last transaction date', c.history.length ? fmtD(c.history[c.history.length - 1].date) : '\u2014'],
              ['Notes', c.notes],
            ]}
          />
          <div>
            <h3 className="font-cond font-semibold text-navy mb-2 flex items-center gap-2">
              <Icon n="History" s={18} />
              Cost-item history
            </h3>
            <Table
              rows={[...c.history].reverse()}
              empty="No transactions recorded."
              cols={[
                {
                  k: 'date',
                  label: 'Date',
                  render: (h) => fmtD(h.date),
                },
                {
                  k: 'type',
                  label: 'Type',
                },
                {
                  k: 'amount',
                  label: 'Amount',
                  render: (h) => pesoSigned(h.amount),
                  tdCls: 'text-right whitespace-nowrap',
                },
                {
                  k: 'ref',
                  label: 'Reference',
                },
                {
                  k: 'by',
                  label: 'Recorded by',
                },
                {
                  k: 'note',
                  label: 'Note',
                  tdCls: 'text-sub min-w-[180px]',
                },
              ]}
            />
          </div>
        </div>
        <div className="space-y-4">
          <Card title="Purchase orders" icon="ReceiptText" bodyClass="p-3">
            {c.linkedPOs.length === 0 ? (
              <p className="text-sm text-sub">No purchase orders linked to this cost code.</p>
            ) : (
              <ul className="space-y-2">
                {c.linkedPOs.map((p) => (
                  <li key={p.id} className="border border-line rounded-lg p-2 text-sm">
                    <div className="flex justify-between gap-2">
                      <RecLink
                        refObj={{
                          type: 'proc',
                          id: p.id,
                        }}
                      >
                        {p.poNo}
                      </RecLink>
                      <span className="font-semibold">{peso(p.poAmount)}</span>
                    </div>
                    <div className="text-xs text-sub">{p.item}</div>
                    <div className="text-xs mt-1">
                      {p.invoiced ? (
                        <span className="text-green-700 flex items-center gap-1">
                          <Icon n="CircleCheck" s={12} />
                          Invoiced: in actual cost
                        </span>
                      ) : p.actualDate && !p.rejected ? (
                        <span className="text-amber-800">Delivered; awaiting invoice (accrued)</span>
                      ) : (
                        <span className="text-brand">Committed; not yet delivered</span>
                      )}
                    </div>
                    {!p.invoiced && p.actualDate && !p.rejected && can('Cost', 'e') && (
                      <Btn
                        size="sm"
                        className="mt-1"
                        icon="RefreshCcw"
                        onClick={async () => {
                          if (
                            await confirm({
                              title: 'Convert committed cost to actual?',
                              message: `Record the invoice for ${p.poNo} (${peso(p.poAmount)}). The amount moves from committed to actual cost.`,
                              ok: 'Record invoice',
                            })
                          )
                            invoiceProc(ctx, C, p, `INV-${p.poNo.slice(-3)}`, p.poAmount);
                        }}
                      >
                        Convert to actual
                      </Btn>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Invoices and receipts" icon="Paperclip" bodyClass="p-3">
            {c.attachments.length === 0 ? (
              <p className="text-sm text-sub">No attachments.</p>
            ) : (
              <ul className="text-sm space-y-1">
                {c.attachments.map((a, i) => (
                  <li key={i} className="flex items-center gap-1.5">
                    <Icon n="FileText" s={14} />
                    {a.name}{' '}
                    <span className="text-xs text-sub">
                      ({a.size}
                      {' KB, '}
                      {fmtD(a.date)})
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <input type="file" id={`att-${id}`} className="sr-only" onChange={(e) => attach(e.target.files[0])} />
            <label
              htmlFor={`att-${id}`}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-semibold cursor-pointer hover:bg-pg"
            >
              <Icon n="Upload" s={16} />
              Attach invoice or receipt
            </label>
            <p className="text-xs text-sub mt-1">
              <NotYet note="Uploads are simulated: the file itself is not stored." /> Simulated upload: only the file name and size are recorded.
            </p>
          </Card>
        </div>
      </div>
    </Modal>
  );
}
export function RecordCostModal({ C, initCost, onClose }) {
  const { update, toast, confirm, log, user, rd } = useApp();
  const submit = async (v) => {
    const c = C.costById[v.costId];
    const amt = num(v.amount);
    const dup = c.history.find((h) => h.type === v.type && v.ref && h.ref === v.ref && num(h.amount) === amt);
    if (
      dup &&
      !(await confirm({
        title: 'Possible duplicate entry',
        message: `A ${v.type.toLowerCase()} of ${peso(amt)} with reference ${v.ref} was already recorded on ${fmtD(dup.date)}. Record it again?`,
        ok: 'Record anyway',
        danger: true,
      }))
    )
      return;
    const before = {
      actual: c.actual,
      committed: c.committed,
      forecast: c.forecast,
    };
    update((d) => {
      const x = d.costs.find((y) => y.id === c.id);
      if (v.type === 'Actual cost') {
        x.actual = num(x.actual) + amt;
        x.etc = Math.max(0, num(x.etc) - amt);
      }
      if (v.type === 'Actual cost against commitment') {
        x.actual = num(x.actual) + amt;
        x.baseCommitted = Math.max(0, num(x.baseCommitted) - amt);
      }
      if (v.type === 'Committed cost') {
        x.baseCommitted = num(x.baseCommitted) + amt;
        x.etc = Math.max(0, num(x.etc) - amt);
      }
      if (v.type === 'Approved change') x.chg = num(x.chg) + amt;
      if (v.type === 'Estimate to complete update') x.etc = amt;
      if (v.act) x.act = v.act;
      x.history.push({
        id: `${x.id}-H${Date.now()}`,
        date: v.date,
        type: v.type,
        amount: amt,
        ref: v.ref || '',
        by: user.name,
        note: v.note || '',
      });
      x.date = v.date;
      x.ref = v.ref || x.ref;
    });
    log(
      v.type === 'Approved change' ? 'Approved change recorded' : 'Cost recorded',
      'Cost',
      c.code,
      v.type.startsWith('Actual')
        ? peso(before.actual)
        : v.type === 'Committed cost'
          ? peso(before.committed)
          : peso(before.forecast),
      `${v.type}: ${pesoSigned(amt)}`,
    );
    toast('success', `${v.type} of ${peso(amt)} recorded on ${c.code}. Cost status recalculated.`);
    onClose();
  };
  return (
    <FormModal
      open
      onClose={onClose}
      title="Record cost"
      icon="ReceiptText"
      submitLabel="Record cost"
      onSubmit={submit}
      intro={
        <Notice icon="Info">
          {'Use '}
          <b>Actual cost</b>
          {' for paid labor, invoices and receipts; '}
          <b>Committed cost</b>
          {' for signed contracts not covered by a purchase order (POs are committed automatically); '}
          <b>Approved change</b>
          {' for budget changes (negative values allowed).'}
        </Notice>
      }
      initial={{
        costId: initCost || '',
        type: 'Actual cost',
        amount: '',
        date: rd,
        ref: '',
        act: '',
        note: '',
      }}
      validate={(v) => {
        const e = {};
        const c = C.costById[v.costId];
        const a = Number(v.amount);
        if (v.amount !== '' && !isNaN(a)) {
          if (v.type !== 'Approved change' && a <= 0) e.amount = 'Enter an amount greater than zero.';
          if (v.type === 'Actual cost against commitment' && c && a > num(c.baseCommitted))
            e.amount = `The amount exceeds the manually committed balance of ${peso(c.baseCommitted)}. Record PO invoices from the purchase order instead.`;
          if (v.type === 'Approved change' && a === 0) e.amount = 'Enter a non-zero change amount.';
        }
        if (validDate(v.date) && v.date > rd) e.date = `Transaction date cannot be after the reporting date (${fmtD(rd)}).`;
        return e;
      }}
      fields={[
        {
          k: 'costId',
          label: 'Cost item',
          type: 'select',
          req: true,
          full: true,
          options: C.costs.map((c) => ({
            v: c.id,
            l: `${c.code} ${c.desc}`,
          })),
        },
        {
          k: 'type',
          label: 'Transaction type',
          type: 'select',
          req: true,
          options: TXN_TYPES,
          placeholder: void 0,
        },
        {
          k: 'amount',
          label: 'Amount',
          type: 'peso',
          req: true,
        },
        {
          k: 'date',
          label: 'Transaction date',
          type: 'date',
          req: true,
        },
        {
          k: 'ref',
          label: 'Invoice or reference number',
          placeholder: 'e.g. OR-10233',
        },
        {
          k: 'act',
          label: 'Link to activity (optional)',
          type: 'select',
          placeholder: 'Keep current link',
          options: C.acts.map((a) => ({
            v: a.id,
            l: `${a.id} ${a.name}`,
          })),
        },
        {
          k: 'note',
          label: 'Notes',
          type: 'textarea',
        },
      ]}
    />
  );
}
