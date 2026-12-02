/* PMS — Project Monitoring System. Procurement module: 11-stage workflow, quotations, POs, deliveries, inspection, invoices. */
import { useEffect, useState } from 'react';
import {
  PEOPLE,
  PEOPLE_LIST,
  RANK,
  ST,
  STAGES,
  STAGE_SHORT,
  SUP,
  addDays,
  diff,
  fmtD,
  nextId,
  num,
  peso,
  pr,
  sum,
  toCSV,
  validDate,
} from '../lib/core';
import { costStatusOf } from '../lib/engine';
import {
  Btn,
  Card,
  Chip,
  DL,
  Empty,
  FilterSelect,
  FormModal,
  Icon,
  KPI,
  Modal,
  Notice,
  PageHead,
  SearchBox,
  Select,
  StatusBadge,
  Table,
  Tabs,
  Toolbar,
  useApp,
} from '../components/ui';
import { RecLink } from './Dashboard';
import { invoiceProc } from './Cost';

export function requestFields(C) {
  return [
    {
      k: 'item',
      label: 'Item name',
      req: true,
      full: true,
    },
    {
      k: 'desc',
      label: 'Description',
    },
    {
      k: 'spec',
      label: 'Specification',
    },
    {
      k: 'qty',
      label: 'Quantity',
      type: 'number',
      req: true,
      min: 0.01,
      step: 'any',
    },
    {
      k: 'unit',
      label: 'Unit',
      req: true,
      placeholder: 'e.g. kg, t, m\xB2, lot',
    },
    {
      k: 'act',
      label: 'Linked schedule activity',
      type: 'select',
      req: true,
      options: C.acts.map((a) => ({
        v: a.id,
        l: `${a.id} ${a.name} (start ${fmtD(a.ps)})`,
      })),
    },
    {
      k: 'costId',
      label: 'Cost code for committed cost',
      type: 'select',
      req: true,
      options: C.costs.map((c) => ({
        v: c.id,
        l: `${c.code} ${c.desc}`,
      })),
    },
    {
      k: 'requester',
      label: 'Requesting person',
      type: 'select',
      req: true,
      options: PEOPLE_LIST,
    },
    {
      k: 'reqDate',
      label: 'Request date',
      type: 'date',
      req: true,
    },
    {
      k: 'required',
      label: 'Required-on-site date',
      type: 'date',
      req: true,
      hint: 'Should be before the linked activity\u2019s planned start.',
    },
    {
      k: 'leadDays',
      label: 'Supplier lead time (days)',
      type: 'number',
      min: 0,
    },
    {
      k: 'longLead',
      label: 'Long-lead item (monitor order-by date)',
      type: 'checkbox',
    },
    {
      k: 'critical',
      label: 'Critical material: a delay prevents the activity from starting or continuing',
      type: 'checkbox',
    },
    {
      k: 'notes',
      label: 'Notes',
      type: 'textarea',
    },
  ];
}
export const nextPO = (db) => {
  let max = 0;
  db.procurements.forEach((p) => {
    const m = String(p.poNo || '').match(/PO-\d{4}-(\d+)/);
    if (m) max = Math.max(max, +m[1]);
  });
  return `PO-2026-${String(max + 1).padStart(3, '0')}`;
};
export function ProcurementPage() {
  const { C, db, update, guard, toast, log, user, intent, clearIntent, nav, openCA, saveFile, rd } = useApp();
  const [tab, setTab] = useState('register');
  const [sel, setSel] = useState(null);
  const [reqForm, setReqForm] = useState(null);
  const [picker, setPicker] = useState(null);
  const [stageF, setStageF] = useState('');
  const [q, setQ] = useState('');
  const [fSt, setFSt] = useState('');
  const [cmp, setCmp] = useState('');
  useEffect(() => {
    if (!intent) return;
    if (intent.open)
      setSel({
        id: intent.open,
      });
    if (intent.action === 'request') startRequest();
    if (intent.action === 'po') setPicker('po');
    if (intent.action === 'delivery') setPicker('delivery');
    clearIntent();
  }, [intent]);
  if (!C) return null;
  function startRequest() {
    if (!guard('Procurement', 'c')) return;
    setReqForm({
      mode: 'add',
      init: {
        item: '',
        desc: '',
        spec: '',
        qty: '',
        unit: '',
        act: '',
        costId: '',
        requester: PEOPLE.pe,
        reqDate: rd,
        required: '',
        leadDays: '',
        longLead: false,
        critical: false,
        notes: '',
      },
    });
  }
  const saveRequest = (v) => {
    const isNew = reqForm.mode === 'add';
    const id = isNew ? nextId(db.procurements, 'PR-') : reqForm.id;
    update((d) => {
      const data = {
        item: v.item,
        desc: v.desc || '',
        spec: v.spec || '',
        qty: num(v.qty),
        unit: v.unit,
        act: v.act,
        costId: v.costId,
        requester: v.requester,
        reqDate: v.reqDate,
        required: v.required,
        leadDays: num(v.leadDays),
        longLead: !!v.longLead,
        critical: !!v.critical,
        notes: v.notes || '',
      };
      if (isNew)
        d.procurements.push(
          pr({
            id,
            pid: C.P.id,
            stage: 1,
            ...data,
          }),
        );
      else
        Object.assign(
          d.procurements.find((p) => p.id === id),
          data,
        );
    });
    const a = C.actById[v.act];
    log(
      isNew ? 'Material request created' : 'Material request edited',
      'Procurement',
      id,
      '\u2014',
      `${v.item}; required ${fmtD(v.required)}`,
    );
    toast('success', `${isNew ? 'Created material request' : 'Saved'} ${id}.`);
    if (a && v.required > a.ps)
      toast(
        'warning',
        `Required-on-site date is after the planned start of ${a.name} (${fmtD(a.ps)}). The activity will be flagged.`,
      );
    setReqForm(null);
  };
  const byStage = STAGES.map((s, i) => C.procs.filter((p) => p.stage === i).length);
  const rows = C.procs.filter(
    (p) =>
      (stageF === '' || p.stage === +stageF) &&
      (!fSt || (fSt === 'closed' ? p.closed : !p.closed && p.st === fSt)) &&
      (!q || `${p.id} ${p.item} ${p.supplier} ${p.poNo} ${p.act}`.toLowerCase().includes(q.toLowerCase())),
  );
  const late = C.procActive.filter((p) => p.st === 'red');
  const long = C.procs.filter((p) => p.longLead);
  const warnings = C.procActive.filter((p) => p.st !== 'green');
  const exportCSV = () =>
    saveFile(
      `PMS_procurement_${C.P.code}.csv`,
      toCSV(rows, [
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
          k: 'required',
          label: 'Required on site',
        },
        {
          k: 'supplier',
          label: 'Supplier',
        },
        {
          k: 'poNo',
          label: 'PO number',
        },
        {
          k: 'poAmount',
          label: 'PO amount',
        },
        {
          k: 'expected',
          label: 'Expected delivery',
        },
        {
          k: 'actualDate',
          label: 'Actual delivery',
        },
        {
          k: 'label',
          label: 'Status',
        },
        {
          k: 'effect',
          label: 'Schedule effect',
        },
      ]),
    );
  const stCol = {
    k: 'st',
    label: 'Status',
    render: (p) => <StatusBadge st={p.st} label={p.label} title={p.reasons.join('; ')} />,
    sort: (p) => -RANK[p.st],
  };
  const open = (p) =>
    setSel({
      id: p.id,
    });
  const tabs = [
    {
      k: 'register',
      label: 'Register',
      icon: 'ClipboardList',
      count: C.procs.length,
    },
    {
      k: 'requests',
      label: 'Material requests',
      icon: 'ListTodo',
      count: C.procs.filter((p) => p.stage <= 1).length,
    },
    {
      k: 'rfq',
      label: 'RFQ and quotations',
      icon: 'Calculator',
      count: C.procs.filter((p) => p.stage >= 2 && p.stage <= 4).length,
    },
    {
      k: 'po',
      label: 'Purchase orders',
      icon: 'ReceiptText',
      count: C.procs.filter((p) => p.poNo).length,
    },
    {
      k: 'delivery',
      label: 'Delivery monitoring',
      icon: 'Truck',
    },
    {
      k: 'inspection',
      label: 'Inspection',
      icon: 'ClipboardCheck',
    },
    {
      k: 'timeline',
      label: 'Timeline',
      icon: 'GanttChartSquare',
    },
    {
      k: 'late',
      label: 'Late deliveries',
      icon: 'TriangleAlert',
      count: late.length,
    },
    {
      k: 'long',
      label: 'Long-lead items',
      icon: 'Clock',
      count: long.length,
    },
  ];
  const cmpItems = C.procs.filter((p) => p.quotes && p.quotes.length);
  const cmpItem = C.procById[cmp] || cmpItems.find((p) => p.stage >= 2 && p.stage <= 4) || cmpItems[0];
  return (
    <div>
      <PageHead
        icon="ShoppingCart"
        title="Procurement monitoring"
        desc="Every material request is linked to a schedule activity and a cost code. PMS compares delivery dates with activity start dates and adds purchase orders to committed cost."
        actions={
          <>
            <Btn icon="Download" onClick={exportCSV}>
              Export CSV
            </Btn>
            <Btn
              icon="Printer"
              onClick={() =>
                nav('reports', {
                  type: 'procurement',
                })
              }
            >
              Procurement report
            </Btn>
            <Btn icon="Truck" onClick={() => setPicker('delivery')}>
              Record delivery
            </Btn>
            <Btn icon="ReceiptText" onClick={() => setPicker('po')}>
              Add purchase order
            </Btn>
            <Btn v="primary" icon="Plus" onClick={startRequest}>
              New material request
            </Btn>
          </>
        }
      />
      <Card
        title="Procurement workflow"
        icon="RefreshCcw"
        className="mb-4"
        desc="Select a stage to filter the register"
        bodyClass="p-3"
      >
        <ol className="flex overflow-x-auto gap-1 pb-1">
          {STAGES.map((s, i) => (
            <li key={s} className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setStageF(stageF === String(i) ? '' : String(i));
                  setTab('register');
                }}
                className={`relative flex flex-col items-start min-w-[112px] px-3 py-2 text-left text-xs border ${stageF === String(i) ? 'bg-navy text-white border-navy' : 'bg-sky2 text-navy border-blue-100 hover:border-brand'}`}
                style={{
                  clipPath:
                    i === STAGES.length - 1
                      ? void 0
                      : 'polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%)',
                }}
                aria-pressed={stageF === String(i)}
              >
                <span className="font-semibold">
                  {i + 1}
                  {'. '}
                  {STAGE_SHORT[i]}
                </span>
                <span className="opacity-80">
                  {byStage[i]}
                  {' item'}
                  {byStage[i] === 1 ? '' : 's'}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </Card>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
        <KPI
          icon="ClipboardList"
          label="Pending requests"
          value={C.procs.filter((p) => !p.closed && p.stage <= 4).length}
          sub="Before purchase order"
          tone="orange"
          onClick={() => setTab('requests')}
        />
        <KPI
          icon="ReceiptText"
          label="Open purchase orders"
          value={C.procs.filter((p) => p.poNo && !p.invoiced).length}
          sub={
            peso(
              sum(
                C.procs.filter((p) => p.poNo && !p.invoiced),
                'poAmount',
              ),
            ) + ' committed'
          }
          onClick={() => setTab('po')}
        />
        <KPI
          icon="Truck"
          label="Late or critical"
          value={late.length}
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
          onClick={() => setTab('late')}
        />
        <KPI
          icon="TriangleAlert"
          label="Delivery risks"
          value={C.procActive.filter((p) => p.st === 'yellow').length}
          s={{
            st: 'yellow',
            label: 'Delivery Risk',
          }}
          onClick={() => {
            setFSt('yellow');
            setTab('register');
          }}
        />
        <KPI
          icon="Clock"
          label="Long-lead items"
          value={long.length}
          sub="Order-by dates tracked"
          onClick={() => setTab('long')}
        />
        <KPI
          icon="Package"
          label="Delivered and closed"
          value={C.procs.filter((p) => p.closed).length}
          sub={`${C.procs.filter((p) => p.actualDate && !p.invoiced && !p.rejected).length} awaiting invoice`}
        />
      </div>
      {warnings.length > 0 && tab === 'register' && (
        <Card title="Procurement-schedule warnings" icon="Bell" className="mb-4" bodyClass="p-3">
          <ul className="space-y-2">
            {warnings
              .sort((a, b) => RANK[b.st] - RANK[a.st])
              .slice(0, 6)
              .map((p) => {
                const a = C.actById[p.act];
                const afterStart = a && validDate(p.expected) && p.expected > a.ps && !p.full && num(a.actual) === 0;
                return (
                  <li
                    key={p.id}
                    className="flex flex-col md:flex-row md:items-center gap-2 rounded-lg border p-2.5"
                    style={{
                      borderColor: ST[p.st].bd,
                    }}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusBadge st={p.st} label={p.label} />
                        <span className="font-semibold text-sm">
                          {afterStart
                            ? `${p.item} is expected after the planned start of ${a.name}.`
                            : `${p.item}: ${p.reasons[0]}.`}
                        </span>
                      </div>
                      <div className="text-xs text-sub mt-0.5">
                        {'Schedule effect: '}
                        {p.effect}
                        {'. '}
                        {p.recommend && (
                          <>
                            {'Recommended action: '}
                            <b className="text-ink">{p.recommend}</b>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Btn size="sm" icon="Eye" onClick={() => open(p)}>
                        Open
                      </Btn>
                      <Btn
                        size="sm"
                        v="orange"
                        icon="Wrench"
                        onClick={() =>
                          openCA({
                            source: 'Procurement',
                            related: p.id,
                            alert: afterStart
                              ? `${p.item} is expected after the planned start of ${a.name}.`
                              : `${p.item}: ${p.reasons[0]}`,
                            problem: p.effect,
                            action: p.recommend,
                            priority: p.st === 'red' ? 'High' : 'Medium',
                          })
                        }
                      >
                        Corrective action
                      </Btn>
                    </div>
                  </li>
                );
              })}
          </ul>
        </Card>
      )}
      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Procurement views" />
      {tab === 'register' && (
        <>
          <Toolbar>
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder="Search item, supplier, PO, activity"
              label="Search procurement"
              className="w-full sm:w-72"
            />
            <FilterSelect
              label="Status"
              value={fSt}
              onChange={setFSt}
              options={[
                {
                  v: 'red',
                  l: 'Late or Critical',
                },
                {
                  v: 'yellow',
                  l: 'Delivery Risk',
                },
                {
                  v: 'green',
                  l: 'On Schedule',
                },
                {
                  v: 'closed',
                  l: 'Closed / delivered',
                },
              ]}
            />
            <FilterSelect
              label="Stage"
              value={stageF}
              onChange={setStageF}
              options={STAGES.map((s, i) => ({
                v: String(i),
                l: s,
              }))}
            />
          </Toolbar>
          <Table
            caption="Procurement register"
            rows={rows}
            onRow={open}
            cols={[
              {
                k: 'id',
                label: 'ID',
                render: (p) => (
                  <span className="font-semibold">
                    {p.id}
                    {p.longLead && <Icon n="Clock" s={12} className="inline ml-1 text-brand" label="Long-lead" />}
                  </span>
                ),
              },
              {
                k: 'item',
                label: 'Item',
                tdCls: 'min-w-[220px]',
                render: (p) => (
                  <div>
                    {p.item}
                    {p.critical && <span className="ml-1 text-[10px] font-bold text-red-700">CRITICAL</span>}
                    <div className="text-xs text-sub">
                      {p.qty} {p.unit}
                    </div>
                  </div>
                ),
              },
              {
                k: 'act',
                label: 'Activity',
                render: (p) => p.act || '\u2014',
              },
              {
                k: 'stage',
                label: 'Stage',
                render: (p) => STAGE_SHORT[p.stage],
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
                k: 'actualDate',
                label: 'Delivered',
                render: (p) => fmtD(p.actualDate),
              },
              {
                k: 'poAmount',
                label: 'PO amount',
                render: (p) => (p.poNo ? peso(p.poAmount) : '\u2014'),
                tdCls: 'text-right whitespace-nowrap',
              },
              stCol,
              {
                k: 'effect',
                label: 'Schedule effect',
                tdCls: 'text-xs text-sub min-w-[180px]',
              },
            ]}
          />
        </>
      )}
      {tab === 'requests' && (
        <Table
          caption="Material requests"
          rows={C.procs.filter((p) => p.stage <= 1)}
          onRow={open}
          empty="No open material requests."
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
              k: 'qty',
              label: 'Quantity',
              render: (p) => `${p.qty} ${p.unit}`,
            },
            {
              k: 'requester',
              label: 'Requested by',
            },
            {
              k: 'reqDate',
              label: 'Request date',
              render: (p) => fmtD(p.reqDate),
            },
            {
              k: 'required',
              label: 'Required on site',
              render: (p) => fmtD(p.required),
            },
            {
              k: 'act',
              label: 'Activity',
            },
            stCol,
          ]}
        />
      )}
      {tab === 'rfq' &&
        (cmpItems.length === 0 ? (
          <Empty icon="Calculator" title="No quotations yet" text="Open a material request and add supplier quotations." />
        ) : (
          <div className="space-y-3">
            <Select
              label="Compare quotations for"
              value={cmpItem ? cmpItem.id : ''}
              onChange={setCmp}
              options={cmpItems.map((p) => ({
                v: p.id,
                l: `${p.id} ${p.item} (${STAGE_SHORT[p.stage]})`,
              }))}
              className="max-w-xl"
            />
            {cmpItem && <QuoteComparison p={cmpItem} C={C} />}
            <Table
              caption="Request-for-quotation list"
              rows={C.procs.filter((p) => p.stage >= 2 && p.stage <= 4)}
              onRow={open}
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
                  k: 'rfqDate',
                  label: 'RFQ date',
                  render: (p) => fmtD(p.rfqDate),
                },
                {
                  k: 'quotes',
                  label: 'Quotations',
                  render: (p) => p.quotes.length,
                },
                {
                  k: 'supplier',
                  label: 'Selected supplier',
                  render: (p) => p.supplier || '\u2014',
                },
                {
                  k: 'aw',
                  label: 'PO approval',
                  render: (p) => (p.awaitingApproval ? <StatusBadge st="yellow" label="Awaiting approval" /> : '\u2014'),
                },
                stCol,
              ]}
            />
          </div>
        ))}
      {tab === 'po' && (
        <Table
          caption="Purchase-order register"
          rows={C.procs.filter((p) => p.poNo)}
          onRow={open}
          cols={[
            {
              k: 'poNo',
              label: 'PO number',
            },
            {
              k: 'poDate',
              label: 'PO date',
              render: (p) => fmtD(p.poDate),
            },
            {
              k: 'item',
              label: 'Item',
              tdCls: 'min-w-[200px]',
            },
            {
              k: 'supplier',
              label: 'Supplier',
            },
            {
              k: 'poAmount',
              label: 'Amount',
              render: (p) => peso(p.poAmount),
              tdCls: 'text-right whitespace-nowrap',
            },
            {
              k: 'costId',
              label: 'Cost code',
              render: (p) => (C.costById[p.costId] ? C.costById[p.costId].code : '\u2014'),
            },
            {
              k: 'inv',
              label: 'Cost treatment',
              render: (p) => (p.invoiced ? <Chip tone="navy">Actual</Chip> : <Chip tone="orange">Committed</Chip>),
            },
            {
              k: 'payment',
              label: 'Payment',
            },
            stCol,
          ]}
        />
      )}
      {tab === 'delivery' && (
        <Table
          caption="Delivery monitoring"
          rows={C.procs.filter((p) => p.poNo)}
          onRow={open}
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
              k: 'actualDate',
              label: 'Actual',
              render: (p) => fmtD(p.actualDate),
            },
            {
              k: 'qtyDel',
              label: 'Delivered / ordered',
              render: (p) => `${p.qtyDel} / ${p.qty} ${p.unit}`,
            },
            {
              k: 'remaining',
              label: 'Remaining',
              render: (p) => `${p.remaining} ${p.unit}`,
            },
            {
              k: 'margin',
              label: 'Float vs required',
              render: (p) => {
                if (p.full) return '\u2014';
                const d = validDate(p.expected) ? diff(p.expected, p.required) : null;
                return d == null ? 'Not confirmed' : `${d >= 0 ? d + ' days early' : -d + ' days late'}`;
              },
              sort: (p) => (validDate(p.expected) ? diff(p.expected, p.required) : -999),
            },
            stCol,
          ]}
        />
      )}
      {tab === 'inspection' && (
        <Table
          caption="Material inspection records"
          rows={C.procs.filter((p) => p.actualDate)}
          onRow={open}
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
              k: 'actualDate',
              label: 'Delivered',
              render: (p) => fmtD(p.actualDate),
            },
            {
              k: 'inspection',
              label: 'Inspection',
              render: (p) => (
                <StatusBadge
                  st={p.inspection === 'Passed' ? 'green' : p.inspection === 'Failed' ? 'red' : 'gray'}
                  label={p.inspection}
                />
              ),
            },
            {
              k: 'acceptance',
              label: 'Acceptance',
              render: (p) => (
                <StatusBadge
                  st={
                    p.acceptance === 'Accepted'
                      ? 'green'
                      : p.acceptance === 'Rejected'
                        ? 'red'
                        : p.acceptance === 'Partial'
                          ? 'yellow'
                          : 'gray'
                  }
                  label={p.acceptance}
                />
              ),
            },
            {
              k: 'inspNote',
              label: 'Inspection note',
              tdCls: 'text-sub text-xs min-w-[200px]',
            },
          ]}
        />
      )}
      {tab === 'timeline' && <ProcTimeline C={C} onOpen={open} />}
      {tab === 'late' && (
        <Table
          caption="Late deliveries"
          rows={late}
          onRow={open}
          empty="No late or critical deliveries."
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
              k: 'required',
              label: 'Required',
              render: (p) => fmtD(p.required),
            },
            {
              k: 'expected',
              label: 'Expected',
              render: (p) => fmtD(p.expected),
            },
            stCol,
            {
              k: 'reason',
              label: 'Reason',
              render: (p) => p.reasons[0],
              tdCls: 'text-xs min-w-[220px]',
            },
            {
              k: 'effect',
              label: 'Schedule effect',
              tdCls: 'text-xs text-sub min-w-[180px]',
            },
          ]}
        />
      )}
      {tab === 'long' && (
        <Table
          caption="Long-lead items"
          rows={long}
          onRow={open}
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
              k: 'leadDays',
              label: 'Lead time',
              render: (p) => `${p.leadDays} days`,
            },
            {
              k: 'orderBy',
              label: 'Order by',
              render: (p) => fmtD(addDays(p.required, -num(p.leadDays))),
              sort: (p) => addDays(p.required, -num(p.leadDays)),
            },
            {
              k: 'poDate',
              label: 'Ordered',
              render: (p) => fmtD(p.poDate),
            },
            {
              k: 'required',
              label: 'Required',
              render: (p) => fmtD(p.required),
            },
            stCol,
          ]}
        />
      )}
      {sel && C.procById[sel.id] && (
        <ProcPanel
          id={sel.id}
          onClose={() => setSel(null)}
          onEdit={(p) => {
            if (!guard('Procurement', 'e')) return;
            setReqForm({
              mode: 'edit',
              id: p.id,
              init: {
                item: p.item,
                desc: p.desc,
                spec: p.spec,
                qty: p.qty,
                unit: p.unit,
                act: p.act,
                costId: p.costId,
                requester: p.requester,
                reqDate: p.reqDate,
                required: p.required,
                leadDays: p.leadDays,
                longLead: p.longLead,
                critical: p.critical,
                notes: p.notes,
              },
            });
          }}
          startAction={sel.action}
        />
      )}
      <FormModal
        open={!!reqForm}
        onClose={() => setReqForm(null)}
        title={reqForm ? (reqForm.mode === 'add' ? 'New material request' : `Edit ${reqForm.id}`) : ''}
        icon="ClipboardList"
        fields={requestFields(C)}
        initial={reqForm ? reqForm.init : {}}
        onSubmit={saveRequest}
        submitLabel={reqForm && reqForm.mode === 'add' ? 'Create material request' : 'Save changes'}
        validate={(v) => {
          const e = {};
          if (validDate(v.reqDate) && validDate(v.required) && v.required < v.reqDate)
            e.required = 'Required-on-site date must be on or after the request date.';
          return e;
        }}
      />
      <Modal
        open={!!picker}
        onClose={() => setPicker(null)}
        title={picker === 'po' ? 'Add purchase order: select item' : 'Record delivery: select purchase order'}
        icon={picker === 'po' ? 'ReceiptText' : 'Truck'}
        size="lg"
      >
        {picker &&
          (() => {
            const list =
              picker === 'po' ? C.procs.filter((p) => !p.poNo) : C.procs.filter((p) => p.poNo && (!p.full || p.rejected));
            return list.length ? (
              <Table
                rows={list}
                onRow={(p) => {
                  setPicker(null);
                  setSel({
                    id: p.id,
                    action: picker,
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
                    k: picker === 'po' ? 'stage' : 'poNo',
                    label: picker === 'po' ? 'Stage' : 'PO number',
                    render: (p) => (picker === 'po' ? STAGE_SHORT[p.stage] : p.poNo),
                  },
                  {
                    k: 'required',
                    label: 'Required',
                    render: (p) => fmtD(p.required),
                  },
                  stCol,
                ]}
              />
            ) : (
              <Empty
                icon="CircleCheck"
                title={picker === 'po' ? 'Every item already has a purchase order' : 'No deliveries outstanding'}
              />
            );
          })()}
      </Modal>
    </div>
  );
}
export function QuoteComparison({ p, C }) {
  const { update, guard, toast, log, rd } = useApp();
  if (!p.quotes.length) return <Empty icon="Calculator" title="No quotations for this item" />;
  const low = Math.min(...p.quotes.map((q) => num(q.amount))),
    fast = Math.min(...p.quotes.map((q) => num(q.lead)));
  const select = (q) => {
    if (!guard('Procurement', 'e')) return;
    update((d) => {
      const x = d.procurements.find((y) => y.id === p.id);
      x.supplier = q.supplier;
      x.stage = Math.max(x.stage, 4);
      x.awaitingApproval = true;
      x.selectedAmount = num(q.amount);
      x.leadDays = num(q.lead) || x.leadDays;
    });
    log('Supplier selected', 'Procurement', p.id, p.supplier || '\u2014', q.supplier);
    toast('success', `${q.supplier} selected. The purchase order is now awaiting approval.`);
  };
  return (
    <Card
      title={`Supplier-quotation comparison: ${p.item}`}
      icon="Calculator"
      desc={`Required on site ${fmtD(p.required)}. Delivery if ordered on ${fmtD(rd)} = reporting date + lead time.`}
    >
      <Table
        rows={p.quotes.map((q, i) => ({
          ...q,
          i,
          eta: addDays(rd, num(q.lead)),
        }))}
        rowKey="i"
        cols={[
          {
            k: 'supplier',
            label: 'Supplier',
            tdCls: 'min-w-[200px]',
            render: (q) => (
              <span className="font-semibold">
                {q.supplier}
                {p.supplier === q.supplier && <Chip tone="navy">Selected</Chip>}
              </span>
            ),
          },
          {
            k: 'amount',
            label: 'Quoted amount',
            render: (q) => (
              <span>
                {peso(q.amount)} {num(q.amount) === low && <Chip tone="blue">Lowest</Chip>}
              </span>
            ),
          },
          {
            k: 'lead',
            label: 'Lead time',
            render: (q) => (
              <span>
                {q.lead}
                {' days '}
                {num(q.lead) === fast && <Chip tone="blue">Fastest</Chip>}
              </span>
            ),
          },
          {
            k: 'eta',
            label: 'Delivery if ordered now',
            render: (q) => fmtD(q.eta),
          },
          {
            k: 'meets',
            label: 'Meets required date',
            render: (q) =>
              q.eta <= p.required ? (
                <StatusBadge st="green" label="Yes" />
              ) : (
                <StatusBadge st="red" label={`${diff(p.required, q.eta)} days late`} />
              ),
            sort: (q) => q.eta,
          },
          {
            k: 'note',
            label: 'Evaluation note',
            tdCls: 'text-xs text-sub min-w-[160px]',
          },
          {
            k: 'x',
            label: 'Action',
            nosort: true,
            render: (q) =>
              p.poNo ? (
                '\u2014'
              ) : (
                <Btn size="sm" icon="CircleCheck" onClick={() => select(q)}>
                  Select supplier
                </Btn>
              ),
          },
        ]}
      />
    </Card>
  );
}
export function ProcTimeline({ C, onOpen }) {
  const rows = C.procs.filter((p) => validDate(p.reqDate) && validDate(p.required));
  if (!rows.length) return <Empty icon="GanttChartSquare" title="No procurement dates to display" />;
  const dates = rows
    .flatMap((p) => [p.reqDate, p.required, p.expected, p.actualDate, C.actById[p.act] && C.actById[p.act].ps].filter(validDate))
    .concat([C.rd]);
  const start = addDays(
      dates.reduce((a, b) => (a < b ? a : b)),
      -5,
    ),
    end = addDays(
      dates.reduce((a, b) => (a > b ? a : b)),
      5,
    );
  const total = Math.max(1, diff(start, end));
  const x = (s) => `${(diff(start, s) / total) * 100}%`;
  return (
    <div className="border border-line rounded-xl bg-white overflow-x-auto">
      <div className="min-w-[860px]">
        <div className="flex text-xs text-sub gap-4 p-3 border-b border-line flex-wrap">
          <span className="flex items-center gap-1">
            <span className="inline-block w-6 h-2 bg-sky2 border border-blue-200" />
            Request to required date
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-brand" />
            PO date
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-2.5 h-2.5 rotate-45 bg-cst" />
            Expected delivery
          </span>
          <span className="flex items-center gap-1">
            <Icon n="CircleCheck" s={12} className="text-green-600" />
            Actual delivery
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-0.5 h-3 bg-red-600" />
            Activity planned start
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-0.5 h-3 bg-navy" />
            Reporting date
          </span>
        </div>
        {rows.map((p) => {
          const a = C.actById[p.act];
          return (
            <button
              type="button"
              key={p.id}
              onClick={() => onOpen(p)}
              className="w-full flex items-center border-b border-slate-100 hover:bg-sky2/50 text-left"
              style={{
                height: 38,
              }}
              title={`${p.item}: ${p.label}`}
            >
              <div className="w-64 shrink-0 px-3 text-xs truncate flex items-center gap-1.5">
                <Icon
                  n={ST[p.st].icon}
                  s={14}
                  style={{
                    color: ST[p.st].dot,
                  }}
                />
                <b>{p.id}</b> {p.item}
              </div>
              <div className="relative flex-1 h-full">
                <div
                  className="absolute top-3.5 h-2.5 bg-sky2 border border-blue-200 rounded"
                  style={{
                    left: x(p.reqDate),
                    width: `${(Math.max(1, diff(p.reqDate, p.required)) / total) * 100}%`,
                  }}
                />
                {a && (
                  <div
                    className="absolute top-1 bottom-1 w-0.5 bg-red-600"
                    style={{
                      left: x(a.ps),
                    }}
                  />
                )}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-navy opacity-60"
                  style={{
                    left: x(C.rd),
                  }}
                />
                {validDate(p.poDate) && (
                  <div
                    className="absolute top-3.5 w-2.5 h-2.5 rounded-full bg-brand -ml-1"
                    style={{
                      left: x(p.poDate),
                    }}
                  />
                )}
                {validDate(p.expected) && !p.full && (
                  <div
                    className="absolute top-3.5 w-2.5 h-2.5 rotate-45 bg-cst -ml-1"
                    style={{
                      left: x(p.expected),
                    }}
                  />
                )}
                {validDate(p.actualDate) && (
                  <div
                    className="absolute top-2.5 -ml-1.5"
                    style={{
                      left: x(p.actualDate),
                    }}
                  >
                    <Icon n="CircleCheck" s={14} className={p.rejected ? 'text-red-600' : 'text-green-600'} />
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function ProcPanel({ id, onClose, onEdit, startAction }) {
  const ctx = useApp();
  const { C, db, update, guard, toast, confirm, log, user, openCA, can, rd } = ctx;
  const [act, setAct] = useState(null);
  useEffect(() => {
    if (startAction === 'po') beginPO();
    if (startAction === 'delivery') setAct('delivery');
  }, []);
  const p = C.procById[id];
  if (!p) return null;
  const a = C.actById[p.act];
  const cost = C.costById[p.costId];
  function beginPO() {
    if (!guard('Procurement', 'c')) return;
    setAct('po');
  }
  const setStage = (fn, msg, audit) => {
    update((d) => fn(d.procurements.find((x) => x.id === id)));
    if (audit) log(audit[0], 'Procurement', id, audit[1], audit[2]);
    toast('success', msg);
  };
  const issueRFQ = () => {
    if (!guard('Procurement', 'e')) return;
    setStage(
      (x) => {
        x.stage = Math.max(x.stage, 2);
        x.rfqDate = rd;
      },
      `Request for quotation issued for ${p.item}.`,
      ['RFQ issued', STAGE_SHORT[p.stage], 'RFQ'],
    );
  };
  const accept = async (ok) => {
    if (!guard('Procurement', 'e')) return;
    if (
      !ok &&
      !(await confirm({
        title: 'Reject material?',
        message: `Reject ${p.item}? The delivery will be marked rejected and the linked activity re-evaluated.`,
        ok: 'Reject material',
        danger: true,
      }))
    )
      return;
    setStage(
      (x) => {
        if (ok) {
          x.acceptance = x.qtyDel >= x.qty ? 'Accepted' : 'Partial';
          if (x.inspection === 'Pending') x.inspection = 'Passed';
          if (x.qtyDel >= x.qty) x.stage = Math.max(x.stage, 8);
        } else {
          x.acceptance = 'Rejected';
          x.inspection = 'Failed';
          x.stage = 8;
        }
      },
      ok ? `${p.item} accepted.` : `${p.item} rejected. A critical alert has been raised.`,
      [ok ? 'Material accepted' : 'Material rejected', p.acceptance, ok ? 'Accepted' : 'Rejected'],
    );
  };
  const pay = () => {
    if (!guard('Procurement', 'e')) return;
    setStage(
      (x) => {
        x.payment = 'Paid';
      },
      'Payment reference recorded.',
      ['Payment recorded', p.payment, 'Paid'],
    );
  };
  const close = async () => {
    if (!guard('Procurement', 'e')) return;
    if (!(p.acceptance === 'Accepted' && p.invoiced)) {
      toast('error', 'Close procurement only after the material is accepted and the invoice is recorded.');
      return;
    }
    if (
      !(await confirm({
        title: 'Close procurement?',
        message: `Close ${p.id}? It will move to Procurement Closure.`,
        ok: 'Close procurement',
      }))
    )
      return;
    setStage(
      (x) => {
        x.stage = 10;
      },
      `${p.id} closed.`,
      ['Procurement closed', STAGE_SHORT[p.stage], 'Closed'],
    );
  };
  const del = async () => {
    if (!guard('Procurement', 'd')) return;
    if (p.invoiced) {
      toast('error', 'This item has an invoice in actual cost and cannot be deleted. Close it instead.');
      return;
    }
    if (
      !(await confirm({
        title: `Delete ${p.id}?`,
        message: `Delete "${p.item}"${p.poNo ? ` and remove ${peso(p.poAmount)} from committed cost` : ''}? This cannot be undone.`,
        ok: 'Delete item',
        danger: true,
      }))
    )
      return;
    update((d) => {
      d.procurements = d.procurements.filter((x) => x.id !== id);
    });
    log('Procurement item deleted', 'Procurement', id, p.item, '\u2014');
    toast('success', `${p.id} deleted.`);
    onClose();
  };
  const steps = [
    p.stage <= 1 && (
      <Btn key="rfq" icon="Send" onClick={issueRFQ}>
        Issue RFQ
      </Btn>
    ),
    !p.poNo && (
      <Btn
        key="q"
        icon="Calculator"
        onClick={() => {
          if (guard('Procurement', 'e')) setAct('quote');
        }}
      >
        Add quotation
      </Btn>
    ),
    !p.poNo && (
      <Btn key="po" v="primary" icon="ReceiptText" onClick={beginPO}>
        {p.awaitingApproval ? 'Approve and issue PO' : 'Create purchase order'}
      </Btn>
    ),
    p.poNo && !p.full && (
      <Btn
        key="exp"
        icon="CalendarDays"
        onClick={() => {
          if (guard('Procurement', 'e')) setAct('expected');
        }}
      >
        Update expected delivery
      </Btn>
    ),
    p.poNo && (!p.full || p.rejected) && (
      <Btn
        key="del"
        v="primary"
        icon="Truck"
        onClick={() => {
          if (guard('Procurement', 'e')) setAct('delivery');
        }}
      >
        {p.rejected ? 'Record replacement delivery' : 'Record delivery'}
      </Btn>
    ),
    p.actualDate && p.inspection === 'Pending' && (
      <Btn
        key="ins"
        icon="ClipboardCheck"
        onClick={() => {
          if (can('Schedule', 'e') || guard('Procurement', 'e')) setAct('inspect');
        }}
      >
        Record inspection
      </Btn>
    ),
    p.actualDate && !['Accepted', 'Rejected'].includes(p.acceptance) && (
      <Btn key="acc" icon="CircleCheck" onClick={() => accept(true)}>
        Accept material
      </Btn>
    ),
    p.actualDate && p.acceptance !== 'Rejected' && !p.invoiced && (
      <Btn key="rej" v="danger" icon="CircleX" onClick={() => accept(false)}>
        Reject material
      </Btn>
    ),
    p.poNo && p.actualDate && !p.invoiced && !p.rejected && (
      <Btn
        key="inv"
        icon="RefreshCcw"
        onClick={() => {
          if (can('Cost', 'e') || guard('Procurement', 'e')) setAct('invoice');
        }}
      >
        Record invoice
      </Btn>
    ),
    p.invoiced && p.payment !== 'Paid' && (
      <Btn key="pay" icon="WalletCards" onClick={pay}>
        Record payment
      </Btn>
    ),
    p.stage < 10 && p.invoiced && p.acceptance === 'Accepted' && (
      <Btn key="cl" icon="Archive" onClick={close}>
        Close procurement
      </Btn>
    ),
  ].filter(Boolean);
  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={`${p.id} ${p.item}`}
      icon="Package"
      subtitle={`${STAGES[p.stage]}; ${p.qty} ${p.unit}${p.supplier ? '; ' + p.supplier : ''}`}
      footer={
        <>
          {can('Procurement', 'd') && (
            <Btn v="danger" icon="Trash2" onClick={del}>
              Delete
            </Btn>
          )}
          <Btn icon="Pencil" onClick={() => onEdit(p)}>
            Edit request
          </Btn>
          <Btn
            v="orange"
            icon="Wrench"
            onClick={() =>
              openCA({
                source: 'Procurement',
                related: p.id,
                alert: `${p.item}: ${p.reasons[0]}`,
                problem: p.effect,
                action: p.recommend,
                priority: p.st === 'red' ? 'High' : 'Medium',
              })
            }
          >
            Create corrective action
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div
            className="rounded-lg border p-3"
            style={{
              borderColor: ST[p.st].bd,
              background: ST[p.st].bg,
            }}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <StatusBadge st={p.st} label={p.label} size="lg" />
              <span className="text-sm font-semibold">
                {'Schedule effect: '}
                {p.effect}
              </span>
            </div>
            <ul className="mt-2 text-sm list-disc pl-5">
              {p.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
            {a && validDate(p.expected) && !p.full && p.expected > a.ps && num(a.actual) === 0 && (
              <p className="mt-2 text-sm font-semibold text-red-900">
                {p.item}
                {' is expected after the planned start of '}
                {a.name}.
              </p>
            )}
            {p.recommend && (
              <p className="text-sm mt-1">
                <b>Recommended action:</b> {p.recommend}
              </p>
            )}
          </div>
          <div>
            <div className="text-xs font-semibold text-sub mb-1">Workflow progress</div>
            <div className="flex gap-0.5">
              {STAGES.map((s, i) => (
                <div
                  key={s}
                  className="flex-1 h-2 rounded"
                  style={{
                    background: i <= p.stage ? (i === p.stage ? '#F58220' : '#1769AA') : '#E2E8F0',
                  }}
                  title={s}
                />
              ))}
            </div>
            <div className="text-xs text-sub mt-1">
              {'Stage '}
              {p.stage + 1}
              {' of '}
              {STAGES.length}
              {': '}
              {STAGES[p.stage]}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {steps.length ? steps : <span className="text-sm text-sub">No further workflow actions. This item is closed.</span>}
          </div>
          <DL
            items={[
              ['Procurement ID', p.id],
              ['Description', p.desc],
              ['Specification', p.spec],
              ['Quantity', `${p.qty} ${p.unit}`],
              [
                'Linked activity',
                a ? (
                  <RecLink
                    refObj={{
                      type: 'act',
                      id: a.id,
                    }}
                  >
                    {a.id} {a.name}
                  </RecLink>
                ) : (
                  'Not linked'
                ),
              ],
              ['Activity planned start', a ? fmtD(a.ps) : '\u2014'],
              ['Requesting person', p.requester],
              ['Request date', fmtD(p.reqDate)],
              ['Required-on-site date', fmtD(p.required)],
              ['RFQ date', fmtD(p.rfqDate)],
              ['Selected supplier', p.supplier],
              ['Purchase-order number', p.poNo],
              ['Purchase-order date', fmtD(p.poDate)],
              ['Purchase-order amount', p.poNo ? peso(p.poAmount) : '\u2014'],
              ['Expected delivery', fmtD(p.expected)],
              ['Actual delivery', fmtD(p.actualDate)],
              ['Quantity delivered', `${p.qtyDel} ${p.unit}`],
              ['Remaining quantity', `${p.remaining} ${p.unit}`],
              ['Inspection result', p.inspection + (p.inspNote ? ` (${p.inspNote})` : '')],
              ['Acceptance status', p.acceptance],
              ['Payment status', p.payment],
              ['Procurement status', p.label],
              [
                'Long-lead item',
                p.longLead ? `Yes (${p.leadDays} days; order by ${fmtD(addDays(p.required, -num(p.leadDays)))})` : 'No',
              ],
              ['Critical material', p.critical ? 'Yes' : 'No'],
              ['Notes', p.notes],
            ]}
          />
          {p.receipts && p.receipts.length > 0 && (
            <div>
              <div className="text-sm font-semibold text-navy mb-1">Delivery receipts</div>
              <ul className="text-sm">
                {p.receipts.map((r, i) => (
                  <li key={i}>
                    {fmtD(r.date)}
                    {': '}
                    {r.qty} {p.unit}
                    {' ('}
                    {r.ref})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="space-y-4">
          <Card title="Cost integration" icon="WalletCards" bodyClass="p-3 text-sm space-y-1">
            {cost ? (
              <>
                <div>
                  <RecLink
                    refObj={{
                      type: 'cost',
                      id: cost.id,
                    }}
                  >
                    {cost.code} {cost.desc}
                  </RecLink>
                </div>
                <div>
                  {'Treatment: '}
                  {!p.poNo ? (
                    'Not yet committed'
                  ) : p.invoiced ? (
                    <b>included in actual cost</b>
                  ) : (
                    <b>included in committed cost</b>
                  )}
                </div>
                <div className="text-xs text-sub">
                  {'Cost item committed '}
                  {peso(cost.committed)}
                  {'; actual '}
                  {peso(cost.actual)}
                  {'; forecast '}
                  {peso(cost.forecast)}.
                </div>
                <StatusBadge st={cost.st} label={cost.label} />
              </>
            ) : (
              <p className="text-sub">No cost code linked. Edit the request to link one.</p>
            )}
          </Card>
          <Card title="Quotations" icon="Calculator" bodyClass="p-3">
            {p.quotes.length === 0 ? (
              <p className="text-sm text-sub">No quotations recorded.</p>
            ) : (
              <ul className="text-sm space-y-1">
                {p.quotes.map((q, i) => (
                  <li key={i} className="flex justify-between gap-2">
                    <span>
                      {q.supplier}
                      {p.supplier === q.supplier && ' (selected)'}
                    </span>
                    <span className="font-semibold whitespace-nowrap">
                      {peso(q.amount)}
                      {'; '}
                      {q.lead}
                      {' d'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Attachments" icon="Paperclip" bodyClass="p-3">
            {(p.attachments || []).length === 0 ? (
              <p className="text-sm text-sub">No attachments.</p>
            ) : (
              <ul className="text-sm">
                {p.attachments.map((f, i) => (
                  <li key={i} className="flex gap-1 items-center">
                    <Icon n="FileText" s={14} />
                    {f.name}
                  </li>
                ))}
              </ul>
            )}
            <input
              type="file"
              id={`pa-${id}`}
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files[0];
                if (!f || !guard('Procurement', 'e')) return;
                update((d) => {
                  d.procurements
                    .find((x) => x.id === id)
                    .attachments.push({
                      name: f.name,
                      size: Math.round(f.size / 1024),
                      date: rd,
                    });
                });
                toast('success', `Attached ${f.name} (simulated).`);
              }}
            />
            <label
              htmlFor={`pa-${id}`}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-semibold cursor-pointer hover:bg-pg"
            >
              <Icon n="Upload" s={16} />
              Attach file
            </label>
          </Card>
        </div>
      </div>
      {act === 'quote' && (
        <FormModal
          open
          onClose={() => setAct(null)}
          title={`Add quotation: ${p.item}`}
          icon="Calculator"
          submitLabel="Add quotation"
          initial={{
            supplier: '',
            amount: '',
            lead: '',
            note: '',
          }}
          fields={[
            {
              k: 'supplier',
              label: 'Supplier',
              type: 'select',
              req: true,
              options: Object.values(SUP),
            },
            {
              k: 'amount',
              label: 'Quoted amount',
              type: 'peso',
              req: true,
              min: 1,
            },
            {
              k: 'lead',
              label: 'Lead time (days)',
              type: 'number',
              req: true,
              min: 0,
            },
            {
              k: 'note',
              label: 'Evaluation note',
              type: 'textarea',
            },
          ]}
          onSubmit={(v) => {
            update((d) => {
              const x = d.procurements.find((y) => y.id === id);
              x.quotes.push({
                supplier: v.supplier,
                amount: num(v.amount),
                lead: num(v.lead),
                note: v.note || '',
              });
              x.stage = Math.max(x.stage, 3);
              if (!x.rfqDate) x.rfqDate = rd;
            });
            log('Supplier quotation recorded', 'Procurement', id, '\u2014', `${v.supplier}: ${peso(v.amount)}`);
            toast('success', 'Quotation added. Compare quotations in the RFQ tab.');
            setAct(null);
          }}
        />
      )}
      {act === 'po' && (
        <FormModal
          open
          onClose={() => setAct(null)}
          title={`Create purchase order: ${p.item}`}
          icon="ReceiptText"
          submitLabel="Issue purchase order"
          intro={
            <Notice icon="Link">
              {'The PO amount is added to '}
              <b>committed cost</b>
              {
                ' of the selected cost code and the forecast is recalculated. The expected delivery is compared with the planned start of '
              }
              {a ? a.name : 'the linked activity'}
              {' ('}
              {a ? fmtD(a.ps) : '\u2014'}).
            </Notice>
          }
          initial={{
            poNo: nextPO(db),
            poDate: rd,
            supplier: p.supplier || (p.quotes[0] && p.quotes[0].supplier) || '',
            poAmount: p.selectedAmount || (p.quotes.find((q) => q.supplier === p.supplier) || p.quotes[0] || {}).amount || '',
            expected: addDays(rd, num(p.leadDays) || 14),
            costId: p.costId,
          }}
          validate={(v) => {
            const e = {};
            if (validDate(v.expected) && validDate(v.poDate) && v.expected < v.poDate)
              e.expected = 'Expected delivery must be on or after the PO date.';
            if (db.procurements.some((x) => x.poNo === v.poNo)) e.poNo = 'This PO number already exists. Use a unique number.';
            return e;
          }}
          fields={[
            {
              k: 'poNo',
              label: 'Purchase-order number',
              req: true,
            },
            {
              k: 'poDate',
              label: 'PO date',
              type: 'date',
              req: true,
            },
            {
              k: 'supplier',
              label: 'Supplier',
              type: 'select',
              req: true,
              options: [...new Set([...p.quotes.map((q) => q.supplier), ...Object.values(SUP)])],
            },
            {
              k: 'poAmount',
              label: 'PO amount',
              type: 'peso',
              req: true,
              min: 1,
            },
            {
              k: 'expected',
              label: 'Expected delivery date',
              type: 'date',
              req: true,
            },
            {
              k: 'costId',
              label: 'Cost code',
              type: 'select',
              req: true,
              options: C.costs.map((c) => ({
                v: c.id,
                l: `${c.code} ${c.desc}`,
              })),
            },
          ]}
          onSubmit={(v) => {
            const c = C.costById[v.costId];
            update((d) => {
              const x = d.procurements.find((y) => y.id === id);
              Object.assign(x, {
                poNo: v.poNo,
                poDate: v.poDate,
                supplier: v.supplier,
                poAmount: num(v.poAmount),
                expected: v.expected,
                costId: v.costId,
                stage: 6,
                awaitingApproval: false,
              });
              const cc = d.costs.find((y) => y.id === v.costId);
              if (cc)
                cc.history.push({
                  id: `${cc.id}-H${Date.now()}`,
                  date: v.poDate,
                  type: 'PO commitment',
                  amount: num(v.poAmount),
                  ref: v.poNo,
                  by: user.name,
                  note: `${p.item} (${v.supplier})`,
                });
            });
            log('Purchase order created', 'Procurement', id, '\u2014', `${v.poNo} (${peso(v.poAmount)})`);
            const newForecast = c.forecast + num(v.poAmount);
            const cs = costStatusOf(newForecast, c.revised);
            toast(
              'success',
              `${v.poNo} issued. Committed cost on ${c.code} increased by ${peso(v.poAmount)}; forecast now ${peso(newForecast)} (${cs.label}).`,
            );
            if (a && v.expected > a.ps)
              toast(
                'warning',
                `${p.item} is expected after the planned start of ${a.name}. Confirm expedited delivery or revise the activity sequence.`,
              );
            setAct(null);
          }}
        />
      )}
      {act === 'expected' && (
        <FormModal
          open
          onClose={() => setAct(null)}
          title="Update expected delivery"
          icon="CalendarDays"
          submitLabel="Save expected date"
          initial={{
            expected: p.expected,
            note: '',
          }}
          fields={[
            {
              k: 'expected',
              label: 'Expected delivery date',
              type: 'date',
              req: true,
              hint: `Required on site ${fmtD(p.required)}${a ? `; activity planned start ${fmtD(a.ps)}` : ''}.`,
            },
            {
              k: 'note',
              label: 'Reason for change',
              type: 'textarea',
              req: true,
            },
          ]}
          onSubmit={(v) => {
            update((d) => {
              const x = d.procurements.find((y) => y.id === id);
              x.expected = v.expected;
              x.notes = [x.notes, `${fmtD(rd)}: ${v.note}`].filter(Boolean).join(' ');
            });
            log('Delivery date changed', 'Procurement', id, fmtD(p.expected), fmtD(v.expected));
            toast('success', 'Expected delivery updated. Linked activity status recalculated.');
            if (a && v.expected > a.ps) toast('warning', `${p.item} is now expected after the planned start of ${a.name}.`);
            setAct(null);
          }}
        />
      )}
      {act === 'delivery' && (
        <FormModal
          open
          onClose={() => setAct(null)}
          title={p.rejected ? 'Record replacement delivery' : 'Record delivery'}
          icon="Truck"
          submitLabel="Record delivery"
          initial={{
            date: rd,
            qty: p.rejected ? p.qty : p.remaining,
            ref: '',
          }}
          validate={(v) => {
            const e = {};
            if (validDate(v.date) && v.date > rd) e.date = `Delivery date cannot be after the reporting date (${fmtD(rd)}).`;
            if (!p.rejected && num(v.qty) > p.remaining) e.qty = `Quantity exceeds the remaining ${p.remaining} ${p.unit}.`;
            return e;
          }}
          fields={[
            {
              k: 'date',
              label: 'Actual delivery date',
              type: 'date',
              req: true,
            },
            {
              k: 'qty',
              label: `Quantity delivered (${p.unit})`,
              type: 'number',
              req: true,
              min: 0.01,
              step: 'any',
              hint: `Ordered ${p.qty} ${p.unit}; delivered so far ${p.qtyDel}. Enter less than the remaining quantity for a partial delivery.`,
            },
            {
              k: 'ref',
              label: 'Delivery receipt number',
              req: true,
            },
          ]}
          onSubmit={(v) => {
            const q = num(v.qty);
            update((d) => {
              const x = d.procurements.find((y) => y.id === id);
              if (p.rejected) {
                x.qtyDel = q;
                x.inspection = 'Pending';
                x.inspNote = '';
                x.acceptance = 'Pending';
              } else x.qtyDel = +(num(x.qtyDel) + q).toFixed(3);
              x.actualDate = v.date;
              x.receipts = [
                ...(x.receipts || []),
                {
                  date: v.date,
                  qty: q,
                  ref: v.ref,
                },
              ];
              const full2 = x.qtyDel >= x.qty;
              x.stage = full2 ? Math.max(x.stage, 7) : 6;
              if (!full2) x.acceptance = 'Partial';
            });
            const full = (p.rejected ? q : num(p.qtyDel) + q) >= num(p.qty);
            log(
              full ? 'Delivery recorded' : 'Partial delivery recorded',
              'Procurement',
              id,
              `${p.qtyDel} ${p.unit}`,
              `${p.rejected ? q : num(p.qtyDel) + q} ${p.unit} (${v.ref})`,
            );
            toast(
              'success',
              full
                ? 'Delivery recorded. Record the inspection result next.'
                : `Partial delivery recorded; ${(num(p.qty) - num(p.qtyDel) - q).toFixed(2)} ${p.unit} remaining.`,
            );
            setAct(null);
          }}
        />
      )}
      {act === 'inspect' && (
        <FormModal
          open
          onClose={() => setAct(null)}
          title="Record material inspection"
          icon="ClipboardCheck"
          submitLabel="Save inspection"
          initial={{
            result: 'Passed',
            note: '',
          }}
          fields={[
            {
              k: 'result',
              label: 'Inspection result',
              type: 'select',
              req: true,
              options: ['Passed', 'Failed'],
              placeholder: void 0,
            },
            {
              k: 'note',
              label: 'Inspection note',
              type: 'textarea',
              req: true,
              hint: 'For example: mill certificate verified; sample dimensions within tolerance.',
            },
          ]}
          onSubmit={(v) => {
            update((d) => {
              const x = d.procurements.find((y) => y.id === id);
              x.inspection = v.result;
              x.inspNote = v.note;
              if (v.result === 'Failed') x.acceptance = 'Rejected';
              x.stage = Math.max(x.stage, 7);
            });
            log(v.result === 'Failed' ? 'Material rejected' : 'Inspection recorded', 'Procurement', id, 'Pending', v.result);
            toast(
              v.result === 'Failed' ? 'warning' : 'success',
              v.result === 'Failed'
                ? `${p.item} failed inspection and is marked rejected.`
                : 'Inspection passed. Accept the material to continue.',
            );
            setAct(null);
          }}
        />
      )}
      {act === 'invoice' && (
        <FormModal
          open
          onClose={() => setAct(null)}
          title="Record invoice (convert committed to actual)"
          icon="RefreshCcw"
          submitLabel="Record invoice"
          initial={{
            inv: '',
            amount: p.poAmount,
          }}
          intro={
            <Notice icon="Info">
              {'The invoice moves '}
              {peso(p.poAmount)}
              {' from committed to actual cost on '}
              {cost ? cost.code : 'the linked cost code'}. PMS allows one invoice per purchase order to prevent duplicate
              recording.
            </Notice>
          }
          fields={[
            {
              k: 'inv',
              label: 'Invoice number',
              req: true,
            },
            {
              k: 'amount',
              label: 'Invoice amount',
              type: 'peso',
              req: true,
              min: 1,
            },
          ]}
          validate={(v) =>
            num(v.amount) > num(p.poAmount) * 1.1
              ? {
                  amount: `Invoice exceeds the PO amount (${peso(p.poAmount)}) by more than 10%. Record a change order first.`,
                }
              : {}
          }
          onSubmit={(v) => {
            if (invoiceProc(ctx, C, p, v.inv, v.amount)) setAct(null);
          }}
        />
      )}
    </Modal>
  );
}
