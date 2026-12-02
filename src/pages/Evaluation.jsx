/* PMS — Project Monitoring System. System evaluation questionnaire (5-point Likert) and results. */
import { useState } from 'react';
import * as RC from 'recharts';
import { EVAL, LIKERT, ROLES, fmtD, nextId, num, pl, toCSV } from '../lib/core';
import {
  Btn,
  CHART_COLORS,
  Card,
  ChartBox,
  Chip,
  Icon,
  Input,
  Modal,
  Notice,
  PageHead,
  Select,
  Table,
  Tabs,
  TextArea,
  tickStyle,
  tipStyle,
  useApp,
} from '../components/ui';

export function EvaluationPage() {
  const { db, update, guard, toast, log, user, role, rd, saveFile, can } = useApp();
  const blank = {
    participant: '',
    role: ROLES[role].name,
    answers: {},
    overall: '',
    useful: '',
    least: '',
    problems: '',
    suggest: '',
    willUse: '',
    willRecommend: '',
  };
  const [v, setV] = useState(blank);
  const [errs, setErrs] = useState({});
  const [done, setDone] = useState(null);
  const [tab, setTab] = useState('form');
  const setA = (k, x) => {
    setV((o) => ({
      ...o,
      answers: {
        ...o.answers,
        [k]: x,
      },
    }));
    setErrs((e) => {
      const n = {
        ...e,
      };
      delete n[k];
      return n;
    });
  };
  const total = EVAL.reduce((s, x) => s + x.items.length, 0);
  const submit = () => {
    if (!guard('Evaluation', 'c')) return;
    const e = {};
    if (!v.participant.trim()) e.participant = 'Enter your participant code (for example R-13). Do not enter your name.';
    if (!v.role) e.role = 'Select your role.';
    EVAL.forEach((s) =>
      s.items.forEach((_, j) => {
        if (!v.answers[`${s.key}${j}`]) e[`${s.key}${j}`] = 'Select one response for this statement.';
      }),
    );
    if (!v.overall) e.overall = 'Select your overall satisfaction.';
    if (!v.willUse) e.willUse = 'Select your willingness to use PMS.';
    if (!v.willRecommend) e.willRecommend = 'Select your willingness to recommend PMS.';
    setErrs(e);
    if (Object.keys(e).length) {
      toast('error', `${pl(Object.keys(e).length, 'item')} still need a response. Unanswered items are highlighted.`);
      const first = document.querySelector('[data-err="1"]');
      first &&
        first.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      return;
    }
    const id = nextId(db.evaluations, 'EV-');
    update((d) => {
      d.evaluations.push({
        id,
        ...v,
        date: rd,
        overall: num(v.overall),
        sample: false,
      });
    });
    log('Evaluation submitted', 'System Evaluation', id, '\u2014', `Participant ${v.participant}`);
    const mean = Object.values(v.answers).reduce((a, b) => a + b, 0) / total;
    setDone({
      id,
      mean,
    });
    setV(blank);
  };
  const stats = EVAL.map((s) => {
    const vals = db.evaluations.flatMap((r) => s.items.map((_, j) => num(r.answers[`${s.key}${j}`])).filter(Boolean));
    const m = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    return {
      name: s.title,
      short: s.title.split(' ')[0],
      mean: +m.toFixed(2),
    };
  });
  const interp = (m) =>
    m >= 4.21 ? 'Strongly Agree' : m >= 3.41 ? 'Agree' : m >= 2.61 ? 'Neutral' : m >= 1.81 ? 'Disagree' : 'Strongly Disagree';
  const Radio = ({ name, value, onChange, options, err, legend }) => (
    <fieldset className={`rounded-lg p-3 ${err ? 'bg-red-50 border border-red-300' : 'bg-pg'}`} data-err={err ? '1' : void 0}>
      <legend className="text-sm font-semibold text-ink px-1">{legend}</legend>
      <div className="flex flex-wrap gap-2 mt-1">
        {options.map((o, i) => {
          const val = typeof o === 'object' ? o.v : o;
          const lab = typeof o === 'object' ? o.l : o;
          const id = `${name}-${i}`;
          return (
            <label
              key={id}
              htmlFor={id}
              className={`flex items-center gap-1.5 text-xs sm:text-sm rounded-lg border px-2.5 py-1.5 cursor-pointer ${value === val ? 'bg-navy text-white border-navy' : 'bg-white border-line hover:border-brand'}`}
            >
              <input
                type="radio"
                id={id}
                name={name}
                className="sr-only"
                checked={value === val}
                onChange={() => onChange(val)}
              />
              {lab}
            </label>
          );
        })}
      </div>
      {err && (
        <p className="text-xs text-red-700 mt-1 flex items-center gap-1" role="alert">
          <Icon n="CircleX" s={14} />
          {err}
        </p>
      )}
    </fieldset>
  );
  const exportCSV = () =>
    saveFile(
      'PMS_evaluation_responses.csv',
      toCSV(db.evaluations, [
        {
          k: 'id',
          label: 'ID',
        },
        {
          k: 'participant',
          label: 'Participant',
        },
        {
          k: 'role',
          label: 'Role',
        },
        {
          k: 'date',
          label: 'Date',
        },
        ...EVAL.flatMap((s) =>
          s.items.map((it, j) => ({
            k: `${s.key}${j}`,
            label: `${s.title} ${j + 1}`,
            csv: (r) => r.answers[`${s.key}${j}`],
          })),
        ),
        {
          k: 'overall',
          label: 'Overall satisfaction',
        },
        {
          k: 'useful',
          label: 'Most useful feature',
        },
        {
          k: 'least',
          label: 'Least useful feature',
        },
        {
          k: 'problems',
          label: 'Problems encountered',
        },
        {
          k: 'suggest',
          label: 'Suggested improvements',
        },
        {
          k: 'willUse',
          label: 'Willing to use',
        },
        {
          k: 'willRecommend',
          label: 'Willing to recommend',
        },
        {
          k: 'sample',
          label: 'Sample data',
          csv: (r) => (r.sample ? 'Yes' : 'No'),
        },
      ]),
    );
  return (
    <div>
      <PageHead
        icon="ClipboardCheck"
        title="System evaluation"
        desc="Five-point Likert questionnaire based on software-quality characteristics (functional suitability, usability, reliability, performance efficiency, security) and usefulness and acceptability."
        actions={
          <Btn icon="Download" onClick={exportCSV}>
            Export responses (CSV)
          </Btn>
        }
      />
      <Tabs
        tabs={[
          {
            k: 'form',
            label: 'Evaluation form',
            icon: 'ClipboardList',
          },
          {
            k: 'results',
            label: 'Results summary',
            icon: 'BarChart3',
            count: db.evaluations.length,
          },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'form' && (
        <div className="max-w-4xl space-y-4">
          <Notice icon="ShieldCheck">
            Participation is voluntary. Use a participant code instead of your name. Responses are stored only in this browser for
            the prototype demonstration.
          </Notice>
          <Card title="Respondent" icon="UserCog">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Participant code"
                req
                value={v.participant}
                onChange={(x) =>
                  setV({
                    ...v,
                    participant: x,
                  })
                }
                err={errs.participant}
                placeholder="e.g. R-13"
              />
              <Select
                label="Role"
                req
                value={v.role}
                onChange={(x) =>
                  setV({
                    ...v,
                    role: x,
                  })
                }
                err={errs.role}
                options={[
                  'Project Manager',
                  'Project Engineer',
                  'Site Engineer',
                  'Quantity Surveyor',
                  'Cost Controller / QS',
                  'Procurement Officer',
                  'Owner Representative',
                  'Administrator',
                  'Client / Viewer',
                ]}
                placeholder="Select…"
              />
            </div>
            <p className="text-xs text-sub mt-3">
              {'Scale: 1 Strongly Disagree, 2 Disagree, 3 Neutral, 4 Agree, 5 Strongly Agree. '}
              {Object.keys(v.answers).length}
              {' of '}
              {total}
              {' statements answered.'}
            </p>
          </Card>
          {EVAL.map((s) => (
            <Card key={s.key} title={s.title} icon="ListTodo">
              <div className="space-y-2">
                {s.items.map((it, j) => (
                  <Radio
                    key={j}
                    name={`${s.key}${j}`}
                    legend={`${j + 1}. ${it}`}
                    value={v.answers[`${s.key}${j}`]}
                    onChange={(x) => setA(`${s.key}${j}`, x)}
                    options={LIKERT.map((l, i) => ({
                      v: i + 1,
                      l: `${i + 1} ${l}`,
                    }))}
                    err={errs[`${s.key}${j}`]}
                  />
                ))}
              </div>
            </Card>
          ))}
          <Card title="Overall assessment" icon="MessageSquare">
            <div className="space-y-3">
              <Radio
                name="overall"
                legend="Overall satisfaction with PMS"
                value={v.overall}
                onChange={(x) =>
                  setV({
                    ...v,
                    overall: x,
                  })
                }
                options={[1, 2, 3, 4, 5].map((n) => ({
                  v: n,
                  l: `${n} ${['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'][n - 1]}`,
                }))}
                err={errs.overall}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Most useful feature"
                  value={v.useful}
                  onChange={(x) =>
                    setV({
                      ...v,
                      useful: x,
                    })
                  }
                />
                <Input
                  label="Least useful feature"
                  value={v.least}
                  onChange={(x) =>
                    setV({
                      ...v,
                      least: x,
                    })
                  }
                />
                <TextArea
                  label="Problems encountered"
                  value={v.problems}
                  onChange={(x) =>
                    setV({
                      ...v,
                      problems: x,
                    })
                  }
                  rows={2}
                />
                <TextArea
                  label="Suggested improvements"
                  value={v.suggest}
                  onChange={(x) =>
                    setV({
                      ...v,
                      suggest: x,
                    })
                  }
                  rows={2}
                />
              </div>
              <Radio
                name="willUse"
                legend="Willingness to use PMS"
                value={v.willUse}
                onChange={(x) =>
                  setV({
                    ...v,
                    willUse: x,
                  })
                }
                options={['Yes', 'Maybe', 'No']}
                err={errs.willUse}
              />
              <Radio
                name="willRecommend"
                legend="Willingness to recommend PMS"
                value={v.willRecommend}
                onChange={(x) =>
                  setV({
                    ...v,
                    willRecommend: x,
                  })
                }
                options={['Yes', 'Maybe', 'No']}
                err={errs.willRecommend}
              />
              <div className="flex justify-end">
                <Btn v="primary" icon="Send" onClick={submit}>
                  Submit evaluation
                </Btn>
              </div>
            </div>
          </Card>
        </div>
      )}
      {tab === 'results' && (
        <div className="space-y-4">
          <Notice tone="orange" icon="Info">
            {db.evaluations.filter((e) => e.sample).length}
            {' of '}
            {db.evaluations.length}
            {' responses are fictional sample data for demonstration.'}
          </Notice>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartBox
              title="Mean score by characteristic"
              icon="BarChart3"
              summary={stats.map((s) => `${s.name} ${s.mean}`).join('; ')}
              render={() => (
                <RC.ResponsiveContainer>
                  <RC.BarChart
                    data={stats}
                    margin={{
                      top: 8,
                      right: 8,
                      left: -20,
                      bottom: 0,
                    }}
                  >
                    <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <RC.XAxis dataKey="short" tick={tickStyle} />
                    <RC.YAxis domain={[0, 5]} tick={tickStyle} />
                    <RC.Tooltip {...tipStyle} labelFormatter={(l, p) => (p && p[0] ? p[0].payload.name : l)} />
                    <RC.Bar dataKey="mean" name="Weighted mean" fill={CHART_COLORS.blue} />
                  </RC.BarChart>
                </RC.ResponsiveContainer>
              )}
            />
            <Card title="Interpretation" icon="ClipboardCheck">
              <Table
                rows={stats.map((s) => ({
                  ...s,
                  id: s.name,
                }))}
                cols={[
                  {
                    k: 'name',
                    label: 'Characteristic',
                  },
                  {
                    k: 'mean',
                    label: 'Mean',
                    render: (s) => s.mean.toFixed(2),
                  },
                  {
                    k: 'int',
                    label: 'Verbal interpretation',
                    render: (s) => interp(s.mean),
                  },
                ]}
              />
              <p className="text-xs text-sub mt-2">
                Interpretation scale: 4.21 to 5.00 Strongly Agree; 3.41 to 4.20 Agree; 2.61 to 3.40 Neutral; 1.81 to 2.60
                Disagree; 1.00 to 1.80 Strongly Disagree.
              </p>
            </Card>
          </div>
          <Table
            caption="Evaluation responses"
            rows={db.evaluations}
            cols={[
              {
                k: 'id',
                label: 'ID',
              },
              {
                k: 'participant',
                label: 'Participant',
              },
              {
                k: 'role',
                label: 'Role',
              },
              {
                k: 'date',
                label: 'Date',
                render: (r) => fmtD(r.date),
              },
              {
                k: 'overall',
                label: 'Overall',
              },
              {
                k: 'useful',
                label: 'Most useful',
              },
              {
                k: 'willUse',
                label: 'Will use',
              },
              {
                k: 'willRecommend',
                label: 'Will recommend',
              },
              {
                k: 'sample',
                label: 'Data',
                render: (r) => (r.sample ? <Chip tone="orange">Sample</Chip> : <Chip tone="blue">Submitted</Chip>),
              },
            ]}
          />
        </div>
      )}
      <Modal
        open={!!done}
        onClose={() => setDone(null)}
        title="Evaluation submitted"
        icon="CircleCheck"
        size="sm"
        footer={
          <Btn
            v="primary"
            onClick={() => {
              setDone(null);
              setTab('results');
            }}
          >
            View results summary
          </Btn>
        }
      >
        {done && (
          <div className="text-center py-2">
            <div className="mx-auto w-fit rounded-full bg-green-100 p-3 text-green-700">
              <Icon n="CircleCheck" s={36} />
            </div>
            <p className="mt-3 font-semibold">
              {'Thank you. Response '}
              {done.id}
              {' has been recorded.'}
            </p>
            <p className="text-sm text-sub mt-1">
              {'Your mean rating was '}
              {done.mean.toFixed(2)}
              {' ('}
              {interp(done.mean)}).
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
