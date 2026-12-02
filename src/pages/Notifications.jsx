/* PMS — Project Monitoring System. Notifications center. */
import { useState } from 'react';
import { ST, fmtDT } from '../lib/core';
import {
  Btn,
  Chip,
  Empty,
  FilterSelect,
  Icon,
  PageHead,
  SEV_LABEL,
  SEV_ST,
  StatusBadge,
  Toolbar,
  useApp,
} from '../components/ui';

export function NotificationsPage() {
  const { C, update, openRec, toast, log } = useApp();
  const [sev, setSev] = useState('');
  const [mod, setMod] = useState('');
  const [unread, setUnread] = useState('');
  if (!C) return null;
  const rows = C.notifs.filter(
    (n) => (!sev || n.sev === sev) && (!mod || n.module === mod) && (!unread || (unread === 'unread' ? !n.read : n.read)),
  );
  const markRead = (keys, val = true) =>
    update((d) => {
      keys.forEach((k) => {
        d.notifRead[k] = val;
      });
    });
  const nUnread = C.notifs.filter((n) => !n.read).length;
  return (
    <div>
      <PageHead
        icon="Bell"
        title="Notifications"
        desc="Alerts are generated automatically from the status engine each time records or the reporting date change."
        actions={
          <Btn
            icon="CircleCheck"
            onClick={() => {
              markRead(C.notifs.map((n) => n.key));
              toast('success', 'All notifications marked as read.');
            }}
            disabled={!nUnread}
          >
            Mark all as read
          </Btn>
        }
      />
      <Toolbar>
        <FilterSelect
          label="Severity"
          value={sev}
          onChange={setSev}
          options={[
            {
              v: 'critical',
              l: 'Critical',
            },
            {
              v: 'warning',
              l: 'Warning',
            },
            {
              v: 'info',
              l: 'Information',
            },
          ]}
        />
        <FilterSelect label="Module" value={mod} onChange={setMod} options={[...new Set(C.notifs.map((n) => n.module))]} />
        <FilterSelect
          label="Show"
          value={unread}
          onChange={setUnread}
          options={[
            {
              v: 'unread',
              l: 'Unread',
            },
            {
              v: 'read',
              l: 'Read',
            },
          ]}
        />
        <span className="text-sm text-sub">
          {nUnread}
          {' unread of '}
          {C.notifs.length}
        </span>
      </Toolbar>
      {rows.length === 0 ? (
        <Empty icon="Bell" title="No notifications match" text="Change the filters to see more alerts." />
      ) : (
        <ul className="space-y-2">
          {rows.map((n) => (
            <li
              key={n.key}
              className={`bg-white rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3 ${n.read ? 'shadow-card opacity-75' : 'shadow-card ring-1 ring-brand/20'}`}
            >
              <div
                className="rounded-lg p-2 h-fit w-fit"
                style={{
                  background: ST[SEV_ST[n.sev]].bg,
                  color: ST[SEV_ST[n.sev]].dot,
                }}
              >
                <Icon n={n.icon} s={20} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  {!n.read && <span className="inline-block w-2 h-2 rounded-full bg-cst" aria-label="Unread" />}
                  <StatusBadge st={SEV_ST[n.sev]} label={SEV_LABEL[n.sev]} />
                  <Chip>{n.module}</Chip>
                  <span className="text-sub">{n.record}</span>
                  <span className="text-sub">{fmtDT(n.ts)}</span>
                </div>
                <div className={`text-sm mt-1 ${n.read ? '' : 'font-semibold'}`}>{n.msg}</div>
              </div>
              <div className="flex gap-2">
                <Btn size="sm" onClick={() => markRead([n.key], !n.read)}>
                  {n.read ? 'Mark unread' : 'Mark read'}
                </Btn>
                {n.ref && (
                  <Btn
                    size="sm"
                    v="primary"
                    icon="Eye"
                    onClick={() => {
                      markRead([n.key]);
                      openRec(n.ref);
                    }}
                  >
                    Open record
                  </Btn>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
