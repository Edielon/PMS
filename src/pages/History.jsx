/* PMS — Project Monitoring System. Activity history (audit trail). */
import { useState } from 'react';
import { fmtDT, toCSV } from '../lib/core';
import { Btn, FilterSelect, PageHead, SearchBox, Table, Toolbar, useApp } from '../components/ui';

export function HistoryPage() {
  const { db, C, saveFile, can } = useApp();
  const [q, setQ] = useState('');
  const [mod, setMod] = useState('');
  const [usr, setUsr] = useState('');
  const [scope, setScope] = useState('project');
  const rows = db.audit.filter(
    (a) =>
      (scope === 'all' || !a.pid || a.pid === C.P.id) &&
      (!mod || a.module === mod) &&
      (!usr || a.user === usr) &&
      (!q || `${a.action} ${a.record} ${a.prev} ${a.next}`.toLowerCase().includes(q.toLowerCase())),
  );
  const cols = [
    {
      k: 'ts',
      label: 'Date and time',
      render: (a) => fmtDT(a.ts),
      csv: (a) => fmtDT(a.ts),
    },
    {
      k: 'user',
      label: 'User',
    },
    {
      k: 'role',
      label: 'Role',
    },
    {
      k: 'action',
      label: 'Action performed',
      tdCls: 'font-semibold',
    },
    {
      k: 'module',
      label: 'Module',
    },
    {
      k: 'record',
      label: 'Related record',
    },
    {
      k: 'prev',
      label: 'Previous value',
      tdCls: 'text-sub',
    },
    {
      k: 'next',
      label: 'New value',
    },
  ];
  return (
    <div>
      <PageHead
        icon="History"
        title="Activity history"
        desc="Audit trail of changes made in PMS: who changed what, when, and the previous and new values."
        actions={
          can('Reports', 'x') && (
            <Btn icon="Download" onClick={() => saveFile('PMS_activity_history.csv', toCSV(rows, cols))}>
              Export CSV
            </Btn>
          )
        }
      />
      <Toolbar>
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Search action, record, value"
          label="Search history"
          className="w-full sm:w-72"
        />
        <FilterSelect label="Module" value={mod} onChange={setMod} options={[...new Set(db.audit.map((a) => a.module))]} />
        <FilterSelect label="User" value={usr} onChange={setUsr} options={[...new Set(db.audit.map((a) => a.user))]} />
        <FilterSelect
          label="Scope"
          value={scope === 'all' ? 'all' : ''}
          onChange={(v) => setScope(v || 'project')}
          all="Current project"
          options={[
            {
              v: 'all',
              l: 'All projects and system',
            },
          ]}
        />
      </Toolbar>
      <Table
        caption="Activity history"
        rows={rows}
        initialSort={{
          k: 'ts',
          dir: 'desc',
        }}
        cols={cols}
      />
    </div>
  );
}
