/* PMS — Project Monitoring System. Help and software guide. */
import { Fragment } from 'react';
import { DESCRIPTION, DISCLAIMER, LIMITATIONS, ROLES, ROLE_DESC, STATUS_HELP } from '../lib/core';
import { Card, Icon, PageHead, StatusBadge } from '../components/ui';

export const WORKFLOW20 = [
  'User signs in.',
  'User creates or selects a project.',
  'User enters project information.',
  'User creates or imports the project schedule.',
  'User establishes the approved schedule baseline.',
  'User creates the project budget and cost codes.',
  'User creates the procurement plan linked to project activities.',
  'Project personnel update actual progress.',
  'Cost personnel update actual and committed costs.',
  'Procurement personnel update requests, purchase orders, and deliveries.',
  'PMS automatically analyzes linked information.',
  'PMS assigns green, yellow, or red statuses.',
  'PMS generates warnings and alerts.',
  'The Project Manager reviews affected activities and root causes.',
  'The Project Manager assigns corrective actions.',
  'Responsible personnel update corrective actions.',
  'PMS generates dashboard summaries and reports.',
  'Management reviews the project\u2019s overall condition.',
  'The system records activity history.',
  'The project is completed and archived.',
];
export const SIMPLE_FLOW = [
  'Project setup',
  'Schedule baseline',
  'Cost budget',
  'Procurement plan',
  'Project updates',
  'Automatic status analysis',
  'Alerts and corrective actions',
  'Reporting and management review',
];
export function IntegrationDiagram() {
  return (
    <svg
      viewBox="0 0 640 330"
      className="w-full max-w-3xl mx-auto"
      role="img"
      aria-label="Integration diagram: schedule, cost and procurement modules exchange data through the PMS status engine, which produces alerts, corrective actions, dashboards and reports."
    >
      <defs>
        <marker id="ah" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="#0B3A6E" />
        </marker>
      </defs>
      {[
        [40, 30, 'Schedule', 'Activities, dates, progress'],
        [440, 30, 'Cost', 'Budget, actual, committed'],
        [240, 230, 'Procurement', 'Requests, POs, deliveries'],
      ].map(([x, y, t, s]) => (
        <g key={t}>
          <rect x={x} y={y} width="160" height="70" rx="12" fill="#EAF4FC" stroke="#1769AA" strokeWidth="2" />
          <text
            x={x + 80}
            y={y + 30}
            textAnchor="middle"
            fontSize="17"
            fontWeight="700"
            fill="#0B3A6E"
            fontFamily="Barlow Semi Condensed, sans-serif"
          >
            {t}
          </text>
          <text x={x + 80} y={y + 50} textAnchor="middle" fontSize="11" fill="#64748B" fontFamily="Barlow, sans-serif">
            {s}
          </text>
        </g>
      ))}
      <rect x="235" y="120" width="170" height="70" rx="12" fill="#0B3A6E" />
      <text
        x="320"
        y="150"
        textAnchor="middle"
        fontSize="16"
        fontWeight="700"
        fill="#fff"
        fontFamily="Barlow Semi Condensed, sans-serif"
      >
        PMS status engine
      </text>
      <text x="320" y="170" textAnchor="middle" fontSize="11" fill="#F58220" fontFamily="Barlow, sans-serif">
        Traffic-light analysis
      </text>
      <path d="M200 65 H440" stroke="#0B3A6E" strokeWidth="1.5" markerEnd="url(#ah)" />
      <text x="320" y="58" textAnchor="middle" fontSize="11" fill="#1F2937">
        Delay cost effects
      </text>
      <path d="M520 100 V260 H400" stroke="#0B3A6E" strokeWidth="1.5" markerStart="url(#ah)" fill="none" />
      <text x="528" y="190" fontSize="11" fill="#1F2937">
        PO amount →
      </text>
      <text x="528" y="204" fontSize="11" fill="#1F2937">
        committed cost
      </text>
      <path d="M120 100 V260 H240" stroke="#0B3A6E" strokeWidth="1.5" fill="none" markerEnd="url(#ah)" />
      <text x="12" y="190" fontSize="11" fill="#1F2937">
        Activity start vs
      </text>
      <text x="12" y="204" fontSize="11" fill="#1F2937">
        required-on-site date
      </text>
      <path d="M200 90 L240 125" stroke="#F58220" strokeWidth="2" markerEnd="url(#ah)" />
      <path d="M440 90 L400 125" stroke="#F58220" strokeWidth="2" markerEnd="url(#ah)" />
      <path d="M320 230 V192" stroke="#F58220" strokeWidth="2" markerEnd="url(#ah)" />
      <rect x="440" y="130" width="0" height="0" />
      <g>
        <rect x="250" y="12" width="140" height="24" rx="12" fill="#FFF1E6" stroke="#F58220" />
        <text x="320" y="28" textAnchor="middle" fontSize="11" fontWeight="600" fill="#9A3412" fontFamily="Barlow, sans-serif">
          Alerts, actions, reports
        </text>
      </g>
      <path d="M320 120 V38" stroke="#F58220" strokeWidth="2" markerEnd="url(#ah)" />
    </svg>
  );
}
export function HelpPage() {
  const faqs = [
    [
      'Why is an activity that has not started marked Delayed?',
      'A critical material linked to it is expected after its planned start date. Open the activity to see the reason and the linked procurement item.',
    ],
    [
      'How is planned progress calculated?',
      'Linearly from the planned start to the planned finish at the reporting date. Project progress is weighted by activity duration.',
    ],
    [
      'When does a purchase order affect cost?',
      'Immediately. Its amount is added to committed cost of the linked cost code. Recording the invoice moves it to actual cost, only once per purchase order.',
    ],
    [
      'What is Forecast at Completion?',
      'Actual cost plus committed cost plus the estimate to complete, plus approved delay costs.',
    ],
    [
      'Can I change the reporting date?',
      'Yes. Use the reporting date in the top bar; every status, chart and report is recalculated for that date.',
    ],
    [
      'Where is my data stored?',
      'In this browser\u2019s local storage. Use Settings to export a backup or reset the demonstration data.',
    ],
  ];
  const how = [
    [
      'Create a project',
      'Projects \u2192 Create project. Complete the required fields and tick the confidentiality acknowledgement. The new project becomes the current project.',
    ],
    [
      'Update schedule progress',
      'Schedule \u2192 Update progress, or open an activity and select Update progress. Enter the actual percentage, actual dates and any delay reason.',
    ],
    [
      'Record costs',
      'Cost \u2192 Record cost. Choose the cost item and transaction type. PMS warns about possible duplicate references.',
    ],
    [
      'Manage procurement',
      'Procurement \u2192 New material request, link it to an activity and cost code, add quotations, select a supplier, issue the purchase order, then record delivery, inspection, acceptance and invoice.',
    ],
    ['Generate reports', 'Reports \u2192 choose a report, set the project, period and status filter, then Print or Download.'],
  ];
  return (
    <div className="max-w-5xl space-y-4">
      <PageHead icon="CircleHelp" title="Help and software guide" desc={DESCRIPTION} />
      <Card title="Overview of PMS" icon="Info">
        <p className="text-sm leading-relaxed">
          PMS (Project Monitoring System) is a web-based prototype developed for the Master of Engineering study “Development and
          Evaluation of Web-Based Software for Schedule, Cost, and Procurement Monitoring among Small Construction Contractors.”
          It replaces separate spreadsheets, printed schedules, site notes, purchase orders and messages with one record in which
          schedule, cost and procurement information are linked and evaluated automatically.
        </p>
      </Card>
      <Card title="Schedule, cost and procurement integration" icon="Link">
        <IntegrationDiagram />
      </Card>
      <Card title="Monitoring flow" icon="RefreshCcw">
        <ol className="flex flex-col items-center gap-1">
          {SIMPLE_FLOW.map((s, i) => (
            <Fragment key={s}>
              <li className="w-full max-w-sm text-center rounded-lg border-2 border-brand bg-sky2 py-2 font-cond font-semibold text-navy">
                {s}
              </li>
              {i < SIMPLE_FLOW.length - 1 && <Icon n="ArrowDown" s={18} className="text-cst" />}
            </Fragment>
          ))}
        </ol>
      </Card>
      <Card title="Project-monitoring workflow (20 steps)" icon="ListTodo">
        <ol className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {WORKFLOW20.map((s, i) => (
            <li key={i} className="flex gap-2 items-start text-sm">
              <span className="shrink-0 w-7 h-7 rounded-full bg-navy text-white text-xs font-bold flex items-center justify-center">
                {i + 1}
              </span>
              <span className="pt-1">{s}</span>
            </li>
          ))}
        </ol>
      </Card>
      <Card title="Status colors" icon="CircleCheck">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          {[
            ['green', 'On Track / Within Budget / On Schedule', STATUS_HELP.green],
            ['yellow', 'At Risk / Budget Warning / Delivery Risk', STATUS_HELP.yellow],
            ['red', 'Delayed / Over Budget / Late / Critical', STATUS_HELP.red],
            ['blue', 'Informational', STATUS_HELP.blue],
            ['gray', 'Not Started / Inactive', STATUS_HELP.gray],
          ].map(([k, l, h]) => (
            <div key={k} className="flex gap-3 items-start border border-line rounded-lg p-3">
              <StatusBadge st={k} label={l.split(' / ')[0]} />
              <div>
                <div className="font-semibold">{l}</div>
                <div className="text-sub">{h}</div>
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-sub mt-3">
          Status is never shown by color alone: every badge carries a text label, an icon and a tooltip. Overall project status is
          the most severe of the schedule, cost and procurement module statuses.
        </p>
      </Card>
      <Card title="User roles" icon="Users">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Object.entries(ROLES).map(([k, r]) => (
            <div key={k} className="border border-line rounded-lg p-3">
              <div className="flex items-center gap-2 font-semibold text-navy">
                <Icon n={r.icon} s={18} className="text-cst" />
                {r.name}
              </div>
              <p className="text-sm text-sub mt-1">{ROLE_DESC[k]}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card title="How to" icon="Wrench">
        <dl className="space-y-3">
          {how.map(([t, d]) => (
            <div key={t}>
              <dt className="font-semibold text-navy">{t}</dt>
              <dd className="text-sm">{d}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card title="Frequently asked questions" icon="MessageSquare">
        <div className="space-y-2">
          {faqs.map(([q, a]) => (
            <details key={q} className="border border-line rounded-lg p-3">
              <summary className="font-semibold cursor-pointer">{q}</summary>
              <p className="text-sm mt-2">{a}</p>
            </details>
          ))}
        </div>
      </Card>
      <Card title="Research-prototype disclaimer and limitations" icon="ShieldCheck">
        <p className="text-sm mb-2">{DISCLAIMER}</p>
        <ul className="text-sm list-disc pl-5 space-y-1">
          {LIMITATIONS.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
