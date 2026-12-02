/* PMS — Project Monitoring System. Comparative user testing (Administrator only). */
import { useEffect, useState } from 'react';
import * as RC from 'recharts';
import { METHODS, TEST_TASKS, fmtDT, iso, nextId, num, pad, toCSV } from '../lib/core';
import {
  Btn,
  CHART_COLORS,
  Card,
  ChartBox,
  Chip,
  Empty,
  FormModal,
  Input,
  Notice,
  PageHead,
  Select,
  StatusBadge,
  Table,
  tickStyle,
  tipStyle,
  useApp,
} from '../components/ui';

export function TestingPage() {
  const { db, update, toast, log, role, saveFile } = useApp();
  const [form, setForm] = useState(false);
  const [timer, setTimer] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [tv, setTv] = useState({
    participant: 'P-07',
    role: 'Project Engineer',
    method: METHODS[1],
    task: TEST_TASKS[0],
  });
  useEffect(() => {
    if (!timer) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [timer]);
  if (role !== 'admin')
    return (
      <div>
        <PageHead icon="FlaskConical" title="Comparative user testing" />
        <Empty
          icon="ShieldCheck"
          title="Administrator access required"
          text="This research-testing page is available only to the Administrator role. Switch roles from the top bar to view it."
        />
      </div>
    );
  const agg = (fn) => METHODS.map((m) => fn(db.tests.filter((t) => t.method === m)));
  const avg = (a, f) => (a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : 0);
  const byTask = TEST_TASKS.map((t, i) => {
    const o = {
      name: `Task ${i + 1}`,
      full: t,
    };
    METHODS.forEach((m, mi) => {
      o[mi ? 'pms' : 'existing'] = +avg(
        db.tests.filter((x) => x.task === t && x.method === m),
        (x) => x.minutes,
      ).toFixed(1);
    });
    return o;
  });
  const summary = [
    {
      name: 'Average time (min)',
      existing: +agg((a) => avg(a, (x) => x.minutes))[0].toFixed(1),
      pms: +agg((a) => avg(a, (x) => x.minutes))[1].toFixed(1),
    },
    {
      name: 'Reporting accuracy (%)',
      existing: +agg((a) => avg(a, (x) => (x.correct ? 100 : 0)))[0].toFixed(1),
      pms: +agg((a) => avg(a, (x) => (x.correct ? 100 : 0)))[1].toFixed(1),
    },
    {
      name: 'Monitoring steps',
      existing: +agg((a) => avg(a, (x) => x.steps))[0].toFixed(1),
      pms: +agg((a) => avg(a, (x) => x.steps))[1].toFixed(1),
    },
    {
      name: 'Problems identified (%)',
      existing: +agg((a) => avg(a, (x) => (x.identified ? 100 : 0)))[0].toFixed(1),
      pms: +agg((a) => avg(a, (x) => (x.identified ? 100 : 0)))[1].toFixed(1),
    },
  ];
  const chart = (title, key, unit, icon) => {
    const d = [
      {
        name: 'Existing method',
        value: summary[key].existing,
        color: '#94A3B8',
      },
      {
        name: 'PMS software',
        value: summary[key].pms,
        color: '#1769AA',
      },
    ];
    return (
      <ChartBox
        title={title}
        icon={icon}
        height={200}
        summary={`Existing ${d[0].value}${unit}; PMS ${d[1].value}${unit}. Sample data.`}
        render={() => (
          <RC.ResponsiveContainer>
            <RC.BarChart
              data={d}
              margin={{
                top: 8,
                right: 8,
                left: -16,
                bottom: 0,
              }}
            >
              <RC.XAxis dataKey="name" tick={tickStyle} />
              <RC.YAxis tick={tickStyle} />
              <RC.Tooltip {...tipStyle} formatter={(v) => `${v}${unit}`} />
              <RC.Bar dataKey="value" name={title}>
                {d.map((x) => (
                  <RC.Cell key={x.name} fill={x.color} />
                ))}
              </RC.Bar>
            </RC.BarChart>
          </RC.ResponsiveContainer>
        )}
      />
    );
  };
  const saveRec = (v) => {
    const start = Date.parse(v.start),
      end = Date.parse(v.end);
    const id = nextId(db.tests, 'T-');
    update((d) => {
      d.tests.push({
        id,
        participant: v.participant,
        role: v.role,
        method: v.method,
        task: v.task,
        start,
        end,
        minutes: +((end - start) / 6e4).toFixed(1),
        correct: v.correct === 'Correct',
        steps: num(v.steps),
        identified: v.identified === 'Yes',
        comments: v.comments || '',
        sample: false,
      });
    });
    log('Testing record added', 'Comparative Testing', id, '\u2014', `${v.participant}; ${v.method}`);
    toast('success', `Testing record ${id} saved.`);
    setForm(null);
    setTimer(null);
  };
  const toLocal = (ts) => {
    const d = new Date(ts);
    return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const cols = [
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
      k: 'method',
      label: 'Test method',
      render: (t) => <Chip tone={t.method === METHODS[1] ? 'blue' : 'gray'}>{t.method === METHODS[1] ? 'PMS' : 'Existing'}</Chip>,
      csv: (t) => t.method,
    },
    {
      k: 'task',
      label: 'Task',
      tdCls: 'min-w-[200px]',
    },
    {
      k: 'start',
      label: 'Start',
      render: (t) => fmtDT(t.start),
      csv: (t) => fmtDT(t.start),
    },
    {
      k: 'end',
      label: 'End',
      render: (t) => fmtDT(t.end),
      csv: (t) => fmtDT(t.end),
    },
    {
      k: 'minutes',
      label: 'Minutes',
    },
    {
      k: 'correct',
      label: 'Result',
      render: (t) => (t.correct ? <StatusBadge st="green" label="Correct" /> : <StatusBadge st="red" label="Incorrect" />),
      csv: (t) => (t.correct ? 'Correct' : 'Incorrect'),
    },
    {
      k: 'steps',
      label: 'Steps',
    },
    {
      k: 'identified',
      label: 'Problem identified',
      render: (t) => (t.identified ? 'Yes' : 'No'),
      csv: (t) => (t.identified ? 'Yes' : 'No'),
    },
    {
      k: 'comments',
      label: 'Comments',
      tdCls: 'text-xs text-sub min-w-[180px]',
    },
    {
      k: 'sample',
      label: 'Data',
      render: (t) => (t.sample ? <Chip tone="orange">Sample</Chip> : <Chip tone="blue">Recorded</Chip>),
      csv: (t) => (t.sample ? 'Sample' : 'Recorded'),
    },
  ];
  return (
    <div>
      <PageHead
        icon="FlaskConical"
        title="Comparative user testing"
        desc="Controlled tasks comparing the Existing Monitoring Method with PMS Web-Based Software. Administrator only."
        actions={
          <>
            <Btn icon="Download" onClick={() => saveFile('PMS_comparative_testing.csv', toCSV(db.tests, cols))}>
              Export CSV
            </Btn>
            <Btn
              v="primary"
              icon="Plus"
              onClick={() =>
                setForm({
                  participant: tv.participant,
                  role: tv.role,
                  method: tv.method,
                  task: tv.task,
                  start: toLocal(Date.now() - 3e5),
                  end: toLocal(Date.now()),
                  correct: 'Correct',
                  steps: '',
                  identified: 'Yes',
                  comments: '',
                })
              }
            >
              Add testing record
            </Btn>
          </>
        }
      />
      <Notice tone="orange" icon="Info" className="mb-4">
        All results shown are fictional demonstration results (sample data) until real sessions are recorded with informed
        consent.
      </Notice>
      <Card title="Timed task session" icon="Clock" className="mb-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <Input
            label="Participant code"
            value={tv.participant}
            onChange={(x) =>
              setTv({
                ...tv,
                participant: x,
              })
            }
          />
          <Select
            label="Test method"
            value={tv.method}
            onChange={(x) =>
              setTv({
                ...tv,
                method: x,
              })
            }
            options={METHODS}
          />
          <Select
            label="Task"
            className="md:col-span-2"
            value={tv.task}
            onChange={(x) =>
              setTv({
                ...tv,
                task: x,
              })
            }
            options={TEST_TASKS.map((t, i) => ({
              v: t,
              l: `${i + 1}. ${t}`,
            }))}
          />
        </div>
        <div className="flex items-center gap-3 mt-3">
          <div className="font-cond text-3xl font-bold text-navy tabular-nums" aria-live="polite">
            {timer ? `${pad(Math.floor((now - timer) / 6e4))}:${pad(Math.floor(((now - timer) / 1e3) % 60))}` : '00:00'}
          </div>
          {!timer ? (
            <Btn
              v="primary"
              icon="Clock"
              onClick={() => {
                setTimer(Date.now());
                setNow(Date.now());
              }}
            >
              Start task timer
            </Btn>
          ) : (
            <Btn
              v="orange"
              icon="CircleCheck"
              onClick={() =>
                setForm({
                  ...tv,
                  start: toLocal(timer),
                  end: toLocal(Date.now()),
                  correct: 'Correct',
                  steps: '',
                  identified: 'Yes',
                  comments: '',
                })
              }
            >
              Stop and record
            </Btn>
          )}
          {timer && <Btn onClick={() => setTimer(null)}>Cancel</Btn>}
        </div>
      </Card>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
        {chart('Average task-completion time', 0, ' min', 'Clock')}
        {chart('Reporting accuracy', 1, '%', 'CircleCheck')}
        {chart('Number of monitoring steps', 2, '', 'ListTodo')}
        {chart('Ability to identify problems', 3, '%', 'Flag')}
      </div>
      <ChartBox
        title="Average completion time by task"
        icon="BarChart3"
        className="mb-4"
        summary="Minutes per task for each method (sample data)."
        render={() => (
          <RC.ResponsiveContainer>
            <RC.BarChart
              data={byTask}
              margin={{
                top: 8,
                right: 8,
                left: -12,
                bottom: 0,
              }}
            >
              <RC.CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
              <RC.XAxis dataKey="name" tick={tickStyle} />
              <RC.YAxis tick={tickStyle} unit=" m" />
              <RC.Tooltip
                {...tipStyle}
                labelFormatter={(l, p) => (p && p[0] ? p[0].payload.full : l)}
                formatter={(v) => `${v} min`}
              />
              <RC.Legend
                wrapperStyle={{
                  fontSize: 12,
                }}
              />
              <RC.Bar dataKey="existing" name="Existing Monitoring Method" fill="#94A3B8" />
              <RC.Bar dataKey="pms" name="PMS Web-Based Software" fill={CHART_COLORS.blue} />
            </RC.BarChart>
          </RC.ResponsiveContainer>
        )}
      />
      <Table
        caption="Testing records"
        rows={db.tests}
        initialSort={{
          k: 'start',
          dir: 'desc',
        }}
        maxH={480}
        cols={cols}
      />
      {form && (
        <FormModal
          open
          onClose={() => setForm(null)}
          title="Record testing result"
          icon="FlaskConical"
          submitLabel="Save testing record"
          initial={form}
          validate={(v) =>
            Date.parse(v.end) <= Date.parse(v.start)
              ? {
                  end: 'End time must be after the start time.',
                }
              : {}
          }
          fields={[
            {
              k: 'participant',
              label: 'Participant code',
              req: true,
            },
            {
              k: 'role',
              label: 'User role',
              type: 'select',
              req: true,
              options: ['Project Manager', 'Project Engineer', 'Site Engineer', 'Quantity Surveyor', 'Procurement Officer'],
            },
            {
              k: 'method',
              label: 'Test method',
              type: 'select',
              req: true,
              options: METHODS,
            },
            {
              k: 'task',
              label: 'Task',
              type: 'select',
              req: true,
              options: TEST_TASKS,
            },
            {
              k: 'start',
              label: 'Start time',
              type: 'datetime-local',
              req: true,
            },
            {
              k: 'end',
              label: 'End time',
              type: 'datetime-local',
              req: true,
            },
            {
              k: 'correct',
              label: 'Result',
              type: 'select',
              req: true,
              options: ['Correct', 'Incorrect'],
            },
            {
              k: 'steps',
              label: 'Number of monitoring steps',
              type: 'number',
              req: true,
              min: 1,
            },
            {
              k: 'identified',
              label: 'Problem successfully identified',
              type: 'select',
              req: true,
              options: ['Yes', 'No'],
            },
            {
              k: 'comments',
              label: 'User comments',
              type: 'textarea',
            },
          ]}
          onSubmit={saveRec}
        />
      )}
    </div>
  );
}
