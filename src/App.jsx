/* PMS — Project Monitoring System. Login page, app shell (sidebar, top bar, toasts, confirm dialog), localStorage persistence. */
import { NotYet } from './components/NotYet';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEMO_LABEL,
  DESCRIPTION,
  DISCLAIMER,
  MODULE_LABEL,
  ROLES,
  ST,
  STAGE_SHORT,
  STORE_KEY,
  TAGLINE,
  canDo,
  seed,
  validDate,
} from './lib/core';
import { computeAll } from './lib/engine';
import { migrateDB } from './lib/cpm/migrate';
import {
  Btn,
  Check,
  Ctx,
  Empty,
  Icon,
  IconBtn,
  Input,
  Logo,
  LogoMark,
  Modal,
  Notice,
  SEV_LABEL,
  SEV_ST,
  StatusBadge,
  caSt,
  prioSt,
} from './components/ui';
import { Dashboard, REF_PAGE } from './pages/Dashboard';
import { SchedulePage } from './pages/Schedule';
import { CostPage } from './pages/Cost';
import { ProcurementPage } from './pages/Procurement';
import { RisksPage } from './pages/Risks';
import { ActionsPage, CAFormModal } from './pages/CorrectiveActions';
import { DocumentsPage } from './pages/Documents';
import { NotificationsPage } from './pages/Notifications';
import { ProjectsPage } from './pages/Projects';
import { UsersPage } from './pages/Users';
import { HistoryPage } from './pages/History';
import { EvaluationPage } from './pages/Evaluation';
import { TestingPage } from './pages/Testing';
import { SettingsPage } from './pages/Settings';
import { HelpPage } from './pages/Help';
import { ReportsPage } from './pages/Reports';

export const NAV = [
  {
    k: 'dashboard',
    label: 'Dashboard',
    icon: 'LayoutDashboard',
    mod: 'Dashboard',
  },
  {
    k: 'projects',
    label: 'Projects',
    icon: 'Building2',
    mod: 'Projects',
  },
  {
    k: 'schedule',
    label: 'Schedule',
    icon: 'CalendarDays',
    mod: 'Schedule',
  },
  {
    k: 'cost',
    label: 'Cost',
    icon: 'PhilippinePeso',
    mod: 'Cost',
  },
  {
    k: 'procurement',
    label: 'Procurement',
    icon: 'ShoppingCart',
    mod: 'Procurement',
  },
  {
    k: 'risks',
    label: 'Risks and Issues',
    icon: 'Flag',
    mod: 'Risks',
  },
  {
    k: 'actions',
    label: 'Corrective Actions',
    icon: 'Wrench',
    mod: 'Actions',
  },
  {
    k: 'documents',
    label: 'Documents',
    icon: 'FolderOpen',
    mod: 'Documents',
  },
  {
    k: 'reports',
    label: 'Reports',
    icon: 'Printer',
    mod: 'Reports',
  },
  {
    k: 'notifications',
    label: 'Notifications',
    icon: 'Bell',
  },
  {
    k: 'users',
    label: 'Users and Roles',
    icon: 'Users',
  },
  {
    k: 'history',
    label: 'Activity History',
    icon: 'History',
  },
  {
    k: 'evaluation',
    label: 'System Evaluation',
    icon: 'ClipboardCheck',
    mod: 'Evaluation',
  },
  {
    k: 'testing',
    label: 'Comparative Testing',
    icon: 'FlaskConical',
    admin: true,
  },
  {
    k: 'settings',
    label: 'Settings',
    icon: 'Settings',
  },
  {
    k: 'help',
    label: 'Help',
    icon: 'CircleHelp',
  },
];
export const PAGES = {
  dashboard: Dashboard,
  projects: ProjectsPage,
  schedule: SchedulePage,
  cost: CostPage,
  procurement: ProcurementPage,
  risks: RisksPage,
  actions: ActionsPage,
  documents: DocumentsPage,
  reports: ReportsPage,
  notifications: NotificationsPage,
  users: UsersPage,
  history: HistoryPage,
  evaluation: EvaluationPage,
  testing: TestingPage,
  settings: SettingsPage,
  help: HelpPage,
};
export const ACT_VERB = {
  v: 'view',
  c: 'create records',
  e: 'edit records',
  a: 'approve records',
  d: 'delete records',
  x: 'export data',
};
export function loadDB() {
  let storageOk = true,
    db = null;
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && (d.version === 1 || d.version === 2) && Array.isArray(d.projects)) {
        // Keep a copy of the saved data before upgrading it, so a failed upgrade never loses it.
        if (d.version === 1) window.localStorage.setItem(STORE_KEY + '-backup', raw);
        db = migrateDB(d).db;
      }
    }
  } catch (e) {
    storageOk = false;
  }
  if (!db) db = migrateDB(seed()).db;
  return {
    db,
    storageOk,
  };
}
export class Boundary extends React.Component {
  constructor(p) {
    super(p);
    this.state = {
      err: null,
    };
  }
  static getDerivedStateFromError(err) {
    return {
      err,
    };
  }
  componentDidCatch(err) {
    console.error('PMS page error:', err);
  }
  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.err)
      this.setState({
        err: null,
      });
  }
  render() {
    if (this.state.err)
      return (
        <div className="bg-white border border-red-200 rounded-xl p-8 text-center max-w-xl mx-auto mt-8" role="alert">
          <div className="mx-auto w-fit rounded-full bg-red-50 p-3 text-red-600">
            <Icon n="TriangleAlert" s={32} />
          </div>
          <h2 className="font-cond text-xl font-bold text-navy mt-3">This page could not be displayed</h2>
          <p className="text-sm text-sub mt-1">
            An unexpected error occurred while showing this page. Your saved data has not been changed. Try another page, or reset
            the demonstration data from Settings if the problem continues.
          </p>
          <p className="text-xs text-slate-400 mt-2 break-all">{String(this.state.err && this.state.err.message)}</p>
          <div className="flex justify-center gap-2 mt-4">
            <Btn
              icon="RefreshCcw"
              onClick={() =>
                this.setState({
                  err: null,
                })
              }
            >
              Try again
            </Btn>
            <Btn
              v="primary"
              icon="LayoutDashboard"
              onClick={() => {
                this.setState({
                  err: null,
                });
                this.props.onHome();
              }}
            >
              Go to dashboard
            </Btn>
          </div>
        </div>
      );
    return this.props.children;
  }
}
export function LoginPage({ onLogin, storageOk }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [remember, setRemember] = useState(true);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = (e) => {
    e && e.preventDefault();
    const er = {};
    const id = email.trim().toLowerCase();
    if (!id) er.email = 'Enter your username, for example admin.';
    if (!pw) er.pw = 'Enter your password.';
    // Accept either the short username (part before "@") or the full demo email.
    const role = Object.keys(ROLES).find((k) => ROLES[k].email === id || ROLES[k].email.split('@')[0] === id);
    if (!er.email && !role) er.email = 'This is not a demo account. Use admin, or one of the demo role buttons below.';
    if (!er.pw && role && pw !== 'demo') er.pw = 'Incorrect password. The demo password is \u201Cdemo\u201D.';
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    setTimeout(() => onLogin(role), 450);
  };
  const quick = (role) => {
    setBusy(true);
    setTimeout(() => onLogin(role), 300);
  };
  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-pg">
      <section
        className="relative bg-navy text-white p-8 lg:p-12 flex flex-col justify-between overflow-hidden"
        aria-label="About PMS"
      >
        <svg className="absolute right-0 bottom-0 opacity-[0.07] w-[520px]" viewBox="0 0 200 200" aria-hidden="true">
          <path d="M20 190V60l60-40 60 40v130" fill="none" stroke="#fff" strokeWidth="6" />
          <rect x="50" y="80" width="60" height="10" rx="5" fill="#fff" />
          <rect x="65" y="105" width="70" height="10" rx="5" fill="#fff" />
          <rect x="50" y="130" width="40" height="10" rx="5" fill="#F58220" />
          <path d="M0 190h200" stroke="#fff" strokeWidth="6" />
        </svg>
        <div className="relative">
          <Logo size={56} light tagline />
        </div>
        <div className="relative my-10 max-w-lg">
          <h1 className="font-cond text-4xl lg:text-5xl font-bold leading-tight">
            {'Schedule, cost and procurement in '}
            <span className="text-cst">one view</span>.
          </h1>
          <p className="mt-4 text-blue-100 text-lg">{DESCRIPTION}</p>
          <ul className="mt-6 space-y-2 text-sm text-blue-50">
            {[
              'Traffic-light status recalculated automatically',
              'Material deliveries checked against activity start dates',
              'Purchase orders flow into committed cost and forecast',
              'Alerts become assigned, tracked corrective actions',
            ].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Icon n="CircleCheck" s={18} className="text-cst" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-blue-200 max-w-lg">
          Master of Engineering research prototype: “Development and Evaluation of Web-Based Software for Schedule, Cost, and
          Procurement Monitoring among Small Construction Contractors.”
        </p>
      </section>
      <section className="flex items-center justify-center p-6 lg:p-12" aria-label="Sign in">
        <div className="w-full max-w-md">
          <h2 className="font-cond text-3xl font-bold text-navy">Sign in</h2>
          <p className="text-sm text-sub mt-1">
            {'Username: '}
            <b>admin</b>
            {' · Password: '}
            <b>demo</b>.
          </p>
          <form onSubmit={submit} className="mt-6 space-y-3" noValidate>
            <Input
              label="Username"
              type="text"
              value={email}
              onChange={setEmail}
              err={errs.email}
              req
              autoComplete="username"
              placeholder="admin"
            />
            <Input
              label="Password"
              type="password"
              value={pw}
              onChange={setPw}
              err={errs.pw}
              req
              autoComplete="current-password"
            />
            <div className="flex items-center justify-between">
              <Check label="Remember me on this device" checked={remember} onChange={setRemember} />
              <button
                type="button"
                className="text-sm text-brand font-semibold hover:underline"
                onClick={() =>
                  setErrs({
                    pw: 'Password reset is not available in the prototype. Use the password \u201Cdemo\u201D.',
                  })
                }
              >
                Forgot password?
              </button>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-brand text-white font-semibold py-2.5 hover:bg-[#125a93] disabled:opacity-60"
            >
              {busy ? (
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : (
                <Icon n="LogIn" s={18} />
              )}
              Sign in
            </button>
          </form>
          <div className="mt-6">
            <div className="text-xs font-semibold text-sub uppercase tracking-wide mb-2 flex items-center gap-2">
              Or continue with a demo role{' '}
              <NotYet note="Real login is planned (main brief §9). Sign-in is a demo: no passwords are checked on a server." />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.entries(ROLES).map(([k, r]) => (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => quick(k)}
                  className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm text-left hover:border-brand hover:bg-sky2 disabled:opacity-60"
                >
                  <Icon n={r.icon} s={18} className="text-cst" />
                  <span>
                    <span className="block font-semibold">{r.name}</span>
                    <span className="block text-xs text-sub">{r.user}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-6 space-y-2">
            <Notice icon="FlaskConical">
              <b>Research notice.</b>
              {
                ' PMS is an academic research prototype. It is not intended for commercial deployment and does not replace professional engineering judgment.'
              }
            </Notice>
            <Notice tone="orange" icon="ShieldCheck">
              <b>Privacy and confidentiality.</b> {DISCLAIMER}
              {' Do not enter confidential personal, supplier, contractual or financial information.'}
            </Notice>
            {!storageOk && (
              <Notice tone="red" icon="TriangleAlert">
                Browser storage is unavailable. The demo will work, but changes will not be kept after you close the page.
              </Notice>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
export function GlobalSearch({ C, openRec }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const boxRef = useRef(null);
  useEffect(() => {
    const f = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', f);
    return () => document.removeEventListener('mousedown', f);
  }, []);
  const res = useMemo(() => {
    if (!C || q.trim().length < 2) return [];
    const s = q.toLowerCase();
    const out = [];
    const add = (type, id, title, sub, st, label) => {
      if (`${id} ${title} ${sub}`.toLowerCase().includes(s))
        out.push({
          type,
          id,
          title,
          sub,
          st,
          label,
        });
    };
    C.acts.forEach((a) => add('act', a.id, `${a.id} ${a.name}`, `Activity; ${a.assignee}`, a.st, a.label));
    C.procs.forEach((p) =>
      add('proc', p.id, `${p.id} ${p.item}`, `Procurement; ${p.poNo || STAGE_SHORT[p.stage]}`, p.st, p.label),
    );
    C.costs.forEach((c) => add('cost', c.id, `${c.code} ${c.desc}`, `Cost; ${c.category}`, c.st, c.label));
    C.risks.forEach((r) => add('risk', r.id, `${r.id} ${r.title}`, `${r.type}; ${r.owner}`, prioSt(r.priority), r.priority));
    C.actions.forEach((a) => add('ca', a.id, `${a.id} ${a.action}`, `Corrective action; ${a.assignee}`, caSt(a.eff), a.eff));
    C.documents.forEach((d) => add('doc', d.id, `${d.no} ${d.name}`, `Document; ${d.category}`, 'blue', `Rev. ${d.rev}`));
    return out.slice(0, 12);
  }, [q, C]);
  const go = (r) => {
    openRec({
      type: r.type,
      id: r.id,
    });
    setOpen(false);
    setQ('');
  };
  return (
    <div ref={boxRef} className="relative w-full max-w-md">
      <label htmlFor="gsearch" className="sr-only">
        Search the project
      </label>
      <Icon n="Search" s={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
      <input
        id="gsearch"
        type="search"
        role="combobox"
        aria-expanded={open && res.length > 0}
        aria-controls="gsearch-list"
        aria-autocomplete="list"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setHi(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHi((h) => Math.min(h + 1, res.length - 1));
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHi((h) => Math.max(h - 1, 0));
          }
          if (e.key === 'Enter' && res[hi]) go(res[hi]);
          if (e.key === 'Escape') setOpen(false);
        }}
        placeholder="Search activities, materials, costs, actions…"
        className="w-full rounded-lg border border-line bg-pg pl-9 pr-3 py-2 text-sm focus:bg-white"
      />
      {open && q.trim().length >= 2 && (
        <div className="absolute z-40 mt-1 w-full bg-white border border-line rounded-xl shadow-xl overflow-hidden">
          {res.length === 0 ? (
            <div className="p-4 text-sm text-sub">No records match “{q}”.</div>
          ) : (
            <ul id="gsearch-list" role="listbox" className="max-h-96 overflow-y-auto py-1">
              {res.map((r, i) => (
                <li key={r.type + r.id} role="option" aria-selected={i === hi}>
                  <button
                    type="button"
                    onMouseEnter={() => setHi(i)}
                    onClick={() => go(r)}
                    className={`w-full text-left px-3 py-2 flex items-center gap-2 ${i === hi ? 'bg-sky2' : ''}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold truncate">{r.title}</div>
                      <div className="text-xs text-sub">{r.sub}</div>
                    </div>
                    <StatusBadge st={r.st} label={r.label} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
export function App() {
  const initial = useMemo(loadDB, []);
  const [db, setDb] = useState(initial.db);
  const [storageOk, setStorageOk] = useState(initial.storageOk);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState('dashboard');
  const [intent, setIntent] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [dlg, setDlg] = useState(null);
  const [caPrefill, setCaPrefill] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const [banner, setBanner] = useState(true);
  const mainRef = useRef(null);
  const session = db.session;
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 500);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(db));
        if (!storageOk) setStorageOk(true);
      } catch (e) {
        if (storageOk) setStorageOk(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [db]);
  const update = useCallback(
    (fn) =>
      setDb((prev) => {
        const d = JSON.parse(JSON.stringify(prev));
        fn(d);
        return d;
      }),
    [],
  );
  const setSession = useCallback(
    (patch) =>
      update((d) => {
        d.session = {
          ...d.session,
          ...patch,
        };
      }),
    [update],
  );
  const role = session.role;
  const roleName = ROLES[role].name;
  const user = {
    name: ROLES[role].user,
    email: ROLES[role].email,
  };
  const pidOk = db.projects.some((p) => p.id === session.pid);
  const pid = pidOk ? session.pid : (db.projects[0] || {}).id;
  const C = useMemo(() => (pid ? computeAll(db, pid, session.rd) : null), [db, pid, session.rd]);
  const toast = useCallback((type, msg) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [
      ...t.slice(-3),
      {
        id,
        type,
        msg,
      },
    ]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 7e3 : 5e3);
  }, []);
  const log = useCallback(
    (action, module, record, prev, next) =>
      update((d) => {
        d.audit.unshift({
          id: `AU-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ts: Date.now(),
          user: ROLES[d.session.role].user,
          role: ROLES[d.session.role].name,
          action,
          module,
          record: String(record == null ? '\u2014' : record),
          prev: String(prev == null ? '\u2014' : prev),
          next: String(next == null ? '\u2014' : next),
          pid: d.session.pid,
        });
        if (d.audit.length > 800) d.audit.length = 800;
      }),
    [update],
  );
  const confirm = useCallback(
    (o) =>
      new Promise((resolve) =>
        setDlg({
          ...o,
          resolve,
        }),
      ),
    [],
  );
  const can = useCallback((mod, a) => canDo(role, mod, a), [role]);
  const guard = useCallback(
    (mod, a) => {
      if (canDo(role, mod, a)) return true;
      toast(
        'error',
        `Your role (${roleName}) cannot ${ACT_VERB[a]} in ${MODULE_LABEL[mod] || mod}. Switch roles from the top bar if you need to.`,
      );
      return false;
    },
    [role, roleName, toast],
  );
  const nav = useCallback((p, it) => {
    setPage(p);
    setIntent(it || null);
    setDrawer(false);
    setBell(false);
    setMenu(false);
    if (mainRef.current) mainRef.current.scrollTop = 0;
    window.scrollTo && window.scrollTo(0, 0);
  }, []);
  const openRec = useCallback(
    (r) => {
      if (!r) return;
      const p = REF_PAGE[r.type];
      if (p)
        nav(p, {
          open: r.id,
        });
    },
    [nav],
  );
  const openCA = useCallback(
    (prefill) => {
      if (!canDo(role, 'Actions', 'c')) {
        guard('Actions', 'c');
        return;
      }
      setCaPrefill(prefill || {});
    },
    [role, guard],
  );
  const saveFile = useCallback(
    async (filename, data) => {
      try {
        if (window.claude && typeof window.claude.use === 'function') {
          const dl = await window.claude.use('downloads');
          if (dl && typeof dl.save === 'function') {
            await dl.save({
              filename,
              data,
            });
            toast('success', `${filename} is ready to save.`);
            return;
          }
        }
      } catch (e) {}
      try {
        const type = /\.csv$/.test(filename)
          ? 'text/csv'
          : /\.json$/.test(filename)
            ? 'application/json'
            : /\.html$/.test(filename)
              ? 'text/html'
              : 'text/plain';
        const url = URL.createObjectURL(
          new Blob([data], {
            type: `${type};charset=utf-8`,
          }),
        );
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2e3);
        toast('success', `Downloaded ${filename}.`);
      } catch (e) {
        toast('error', 'The file could not be downloaded in this browser. Try again or use Print instead.');
      }
    },
    [toast],
  );
  const importData = useCallback(
    (incoming) => {
      incoming.session = {
        ...incoming.session,
        loggedIn: true,
        role: db.session.role,
        pid: (incoming.projects[0] || {}).id,
        rd: db.session.rd,
      };
      setDb(incoming);
      nav('dashboard');
    },
    [db.session.role, db.session.rd, nav],
  );
  const resetDemo = useCallback(() => {
    const fresh = migrateDB(seed()).db;
    fresh.session = {
      ...fresh.session,
      loggedIn: true,
      role: db.session.role,
    };
    setDb(fresh);
    nav('dashboard');
    toast('success', 'Demonstration data has been reset to the original state.');
  }, [db.session.role, nav, toast]);
  const login = (r) => {
    update((d) => {
      d.session = {
        ...d.session,
        loggedIn: true,
        role: r,
      };
      const u = d.users.find((x) => x.role === r && x.status === 'Active');
      if (u) u.lastLogin = Date.now();
    });
    log('User signed in', 'Users and Roles', ROLES[r].user, '\u2014', ROLES[r].name);
    setPage('dashboard');
    toast('success', `Signed in as ${ROLES[r].user} (${ROLES[r].name}).`);
  };
  const signOut = async () => {
    if (
      !(await confirm({
        title: 'Sign out?',
        message: 'You will return to the sign-in page. Your data stays saved in this browser.',
        ok: 'Sign out',
      }))
    )
      return;
    log('User signed out', 'Users and Roles', user.name, '\u2014', '\u2014');
    setSession({
      loggedIn: false,
    });
    setMenu(false);
  };
  const switchRole = (r) => {
    if (r === role) return;
    log('User role changed', 'Users and Roles', 'Demo session', roleName, ROLES[r].name);
    setSession({
      role: r,
    });
    toast('info', `Now viewing as ${ROLES[r].name} (${ROLES[r].user}).`);
  };
  const ctx = {
    db,
    C,
    session: {
      ...session,
      pid,
    },
    setSession,
    update,
    log,
    toast,
    confirm,
    guard,
    can,
    role,
    roleName,
    user,
    rd: session.rd,
    nav,
    intent,
    clearIntent: () => setIntent(null),
    openRec,
    openCA,
    saveFile,
    resetDemo,
    importData,
    storageOk,
  };
  if (loading)
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-pg" role="status" aria-live="polite">
        <LogoMark size={72} />
        <div className="font-cond text-2xl font-bold text-navy">PMS — Project Monitoring System</div>
        <div className="text-sm font-semibold text-cst">{TAGLINE}</div>
        <div className="w-48 h-1.5 bg-line rounded-full overflow-hidden">
          <div className="h-full w-1/2 bg-brand rounded-full animate-pulse" />
        </div>
        <span className="text-sm text-sub">Loading project data…</span>
      </div>
    );
  if (!session.loggedIn)
    return (
      <Ctx.Provider value={ctx}>
        <LoginPage onLogin={login} storageOk={storageOk} />
        <Toasts toasts={toasts} setToasts={setToasts} />
      </Ctx.Provider>
    );
  const Page = PAGES[page] || Dashboard;
  const unread = C ? C.notifs.filter((n) => !n.read).length : 0;
  const overdue = C ? C.actions.filter((a) => a.eff === 'Overdue').length : 0;
  const navItems = NAV.filter((n) => !n.admin || role === 'admin');
  const activeProjects = db.projects.filter((p) => p.status !== 'Archived' || p.id === pid);
  const SideNav = ({ mobile }) => (
    <nav aria-label="Main navigation" className="flex-1 overflow-y-auto py-2">
      <ul className="space-y-0.5 px-2">
        {navItems.map((n) => {
          const active = page === n.k;
          const badge = n.k === 'notifications' ? unread : n.k === 'actions' ? overdue : 0;
          return (
            <li key={n.k}>
              <button
                type="button"
                onClick={() => nav(n.k)}
                aria-current={active ? 'page' : void 0}
                title={collapsed && !mobile ? n.label : void 0}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${active ? 'bg-white/15 text-white' : 'text-blue-100 hover:bg-white/10 hover:text-white'}`}
              >
                <span className="relative">
                  <Icon n={n.icon} s={20} className={active ? 'text-cst' : ''} />
                  {badge > 0 && collapsed && !mobile && <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-cst" />}
                </span>
                {(!collapsed || mobile) && (
                  <>
                    <span className="flex-1 text-left truncate">{n.label}</span>
                    {badge > 0 && (
                      <span
                        className={`text-[11px] font-bold rounded-full px-1.5 min-w-[20px] text-center ${n.k === 'actions' ? 'bg-red-600 text-white' : 'bg-cst text-white'}`}
                        aria-label={`${badge} ${n.k === 'actions' ? 'overdue' : 'unread'}`}
                      >
                        {badge}
                      </span>
                    )}
                    {n.admin && <Icon n="ShieldCheck" s={14} className="text-blue-200" label="Administrator only" />}
                  </>
                )}
              </button>
            </li>
          );
        })}
        <li className="pt-2 mt-2 border-t border-white/10">
          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-blue-100 hover:bg-white/10 hover:text-white"
            title={collapsed && !mobile ? 'Sign Out' : void 0}
          >
            <Icon n="LogOut" s={20} />
            {(!collapsed || mobile) && 'Sign Out'}
          </button>
        </li>
      </ul>
    </nav>
  );
  return (
    <Ctx.Provider value={ctx}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] bg-white text-navy px-3 py-2 rounded-lg shadow"
      >
        Skip to main content
      </a>
      <div className="min-h-screen flex bg-pg">
        <aside
          className={`no-print hidden lg:flex flex-col bg-navy text-white sticky top-0 h-screen transition-all ${collapsed ? 'w-[72px]' : 'w-64'}`}
          aria-label="Sidebar"
        >
          <div
            className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between'} px-3 py-3 border-b border-white/10`}
          >
            {collapsed ? <LogoMark size={38} /> : <Logo size={38} light tagline />}
          </div>
          <SideNav />
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="flex items-center gap-2 justify-center py-3 text-xs text-blue-200 hover:text-white border-t border-white/10"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Icon n={collapsed ? 'PanelLeftOpen' : 'PanelLeftClose'} s={18} />
            {!collapsed && 'Collapse'}
          </button>
        </aside>
        {drawer && (
          <div className="no-print fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
            <div className="absolute inset-0 bg-slate-900/50" onClick={() => setDrawer(false)} />
            <aside className="absolute left-0 top-0 bottom-0 w-72 bg-navy text-white flex flex-col shadow-2xl">
              <div className="flex items-center justify-between px-3 py-3 border-b border-white/10">
                <Logo size={36} light tagline />
                <IconBtn icon="X" label="Close menu" onClick={() => setDrawer(false)} className="text-white hover:bg-white/10" />
              </div>
              <div className="px-3 py-2 border-b border-white/10 space-y-2">
                <label className="block text-xs text-blue-200" htmlFor="m-role">
                  Demo role
                </label>
                <select
                  id="m-role"
                  value={role}
                  onChange={(e) => switchRole(e.target.value)}
                  className="w-full rounded-lg text-ink text-sm px-2 py-1.5"
                >
                  {Object.entries(ROLES).map(([k, r]) => (
                    <option key={k} value={k}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <SideNav mobile />
            </aside>
          </div>
        )}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="no-print sticky top-0 z-30 bg-white border-b border-line">
            <div className="flex items-center gap-2 px-3 sm:px-4 py-2">
              <IconBtn icon="Menu" label="Open menu" className="lg:hidden" onClick={() => setDrawer(true)} />
              <div className="lg:hidden">
                <Logo size={32} compact />
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <label htmlFor="proj" className="sr-only">
                  Current project
                </label>
                <Icon n="Building2" s={18} className="text-brand hidden sm:block" />
                <select
                  id="proj"
                  value={pid}
                  onChange={(e) => {
                    setSession({
                      pid: e.target.value,
                    });
                    toast('info', `Project changed to ${db.projects.find((p) => p.id === e.target.value).name}.`);
                  }}
                  className="max-w-[160px] sm:max-w-[260px] truncate rounded-lg border border-line bg-white px-2 py-1.5 text-sm font-semibold text-navy"
                >
                  {activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="hidden md:block flex-1 px-2">
                <GlobalSearch C={C} openRec={openRec} />
              </div>
              <div className="flex-1 md:hidden" />
              <div className="hidden xl:flex items-center gap-1.5 text-sm">
                <label htmlFor="rd" className="text-xs font-semibold text-sub whitespace-nowrap">
                  Reporting date
                </label>
                <input
                  id="rd"
                  type="date"
                  value={session.rd}
                  onChange={(e) => {
                    if (validDate(e.target.value)) {
                      setSession({
                        rd: e.target.value,
                      });
                    }
                  }}
                  className="rounded-lg border border-line px-2 py-1 text-sm"
                />
                <label htmlFor="period" className="sr-only">
                  Reporting period
                </label>
                <select
                  id="period"
                  value={session.period}
                  onChange={(e) =>
                    setSession({
                      period: e.target.value,
                    })
                  }
                  className="rounded-lg border border-line px-2 py-1 text-sm"
                >
                  <option>Weekly</option>
                  <option>Monthly</option>
                </select>
              </div>
              <div className="relative">
                <IconBtn
                  icon="Bell"
                  label={`Notifications, ${unread} unread`}
                  onClick={() => {
                    setBell(!bell);
                    setMenu(false);
                  }}
                  aria-expanded={bell}
                />
                {unread > 0 && (
                  <span
                    className="pointer-events-none absolute top-0.5 right-0.5 bg-cst text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center"
                    aria-hidden="true"
                  >
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
                {bell && C && (
                  <div className="absolute right-0 mt-2 w-[340px] max-w-[90vw] bg-white border border-line rounded-xl shadow-xl z-40">
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-line">
                      <span className="font-cond font-semibold text-navy">Notifications</span>
                      <button
                        type="button"
                        className="text-xs text-brand font-semibold"
                        onClick={() => {
                          update((d) => {
                            C.notifs.forEach((n) => {
                              d.notifRead[n.key] = true;
                            });
                          });
                        }}
                      >
                        Mark all read
                      </button>
                    </div>
                    <ul className="max-h-80 overflow-y-auto divide-y divide-line">
                      {C.notifs
                        .slice()
                        .sort((a, b) => (a.read === b.read ? 0 : a.read ? 1 : -1))
                        .slice(0, 7)
                        .map((n) => (
                          <li key={n.key}>
                            <button
                              type="button"
                              className="w-full text-left px-4 py-2.5 flex gap-2 hover:bg-pg"
                              onClick={() => {
                                update((d) => {
                                  d.notifRead[n.key] = true;
                                });
                                setBell(false);
                                n.ref && openRec(n.ref);
                              }}
                            >
                              <Icon
                                n={n.icon}
                                s={18}
                                style={{
                                  color: ST[SEV_ST[n.sev]].dot,
                                }}
                                className="mt-0.5"
                              />
                              <span className="min-w-0">
                                <span className={`block text-sm ${n.read ? 'text-sub' : 'font-semibold'}`}>{n.msg}</span>
                                <span className="text-xs text-sub">
                                  {SEV_LABEL[n.sev]}
                                  {'; '}
                                  {n.module}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => nav('notifications')}
                      className="w-full text-center text-sm font-semibold text-brand py-2.5 border-t border-line hover:bg-pg"
                    >
                      View all notifications
                    </button>
                  </div>
                )}
              </div>
              <IconBtn icon="CircleHelp" label="Help" onClick={() => nav('help')} className="hidden sm:inline-flex" />
              <div className="hidden lg:flex items-center gap-1.5">
                <label htmlFor="role" className="sr-only">
                  Switch demo role
                </label>
                <select
                  id="role"
                  value={role}
                  onChange={(e) => switchRole(e.target.value)}
                  className="rounded-lg border border-line bg-sky2 px-2 py-1.5 text-sm font-semibold text-navy"
                  title="Switch demo role"
                >
                  {Object.entries(ROLES).map(([k, r]) => (
                    <option key={k} value={k}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMenu(!menu);
                    setBell(false);
                  }}
                  aria-expanded={menu}
                  aria-label="Profile menu"
                  className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-pg"
                >
                  <span className="w-8 h-8 rounded-full bg-navy text-white text-xs font-bold flex items-center justify-center">
                    {user.name
                      .replace('Engr. ', '')
                      .split(' ')
                      .map((s) => s[0])
                      .join('')
                      .slice(0, 2)}
                  </span>
                  <span className="hidden 2xl:block text-left leading-tight">
                    <span className="block text-sm font-semibold">{user.name}</span>
                    <span className="block text-xs text-sub">{roleName}</span>
                  </span>
                </button>
                {menu && (
                  <div className="absolute right-0 mt-2 w-64 bg-white border border-line rounded-xl shadow-xl z-40 py-2">
                    <div className="px-4 pb-2 border-b border-line">
                      <div className="font-semibold">{user.name}</div>
                      <div className="text-xs text-sub">
                        {roleName}
                        {'; '}
                        {user.email}
                      </div>
                    </div>
                    {[
                      ['Users and roles', 'Users', 'users'],
                      ['Settings', 'Settings', 'settings'],
                      ['Help and guide', 'CircleHelp', 'help'],
                    ].map(([l, i, p]) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => nav(p)}
                        className="w-full text-left px-4 py-2 text-sm flex items-center gap-2 hover:bg-pg"
                      >
                        <Icon n={i} s={16} />
                        {l}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={signOut}
                      className="w-full text-left px-4 py-2 text-sm flex items-center gap-2 hover:bg-pg text-red-700"
                    >
                      <Icon n="LogOut" s={16} />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="md:hidden px-3 pb-2 flex gap-2 items-center">
              <GlobalSearch C={C} openRec={openRec} />
              <label htmlFor="rd-m" className="sr-only">
                Reporting date
              </label>
              <input
                id="rd-m"
                type="date"
                value={session.rd}
                onChange={(e) =>
                  validDate(e.target.value) &&
                  setSession({
                    rd: e.target.value,
                  })
                }
                className="rounded-lg border border-line px-2 py-1.5 text-sm w-[140px]"
              />
            </div>
            <div className="hidden md:flex xl:hidden px-4 pb-2 items-center gap-2 text-sm">
              <label htmlFor="rd-t" className="text-xs font-semibold text-sub">
                Reporting date
              </label>
              <input
                id="rd-t"
                type="date"
                value={session.rd}
                onChange={(e) =>
                  validDate(e.target.value) &&
                  setSession({
                    rd: e.target.value,
                  })
                }
                className="rounded-lg border border-line px-2 py-1 text-sm"
              />
              <select
                aria-label="Reporting period"
                value={session.period}
                onChange={(e) =>
                  setSession({
                    period: e.target.value,
                  })
                }
                className="rounded-lg border border-line px-2 py-1 text-sm"
              >
                <option>Weekly</option>
                <option>Monthly</option>
              </select>
              <span className="ml-auto lg:hidden">
                <select
                  aria-label="Switch demo role"
                  value={role}
                  onChange={(e) => switchRole(e.target.value)}
                  className="rounded-lg border border-line bg-sky2 px-2 py-1 text-sm font-semibold text-navy"
                >
                  {Object.entries(ROLES).map(([k, r]) => (
                    <option key={k} value={k}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </span>
            </div>
          </header>
          {banner && C && C.P.demo && (
            <div className="no-print bg-cstl border-b border-orange-200 text-orange-900 text-xs sm:text-sm px-4 py-2 flex items-start gap-2">
              <Icon n="ShieldCheck" s={16} className="mt-0.5" />
              <div className="flex-1">
                <b>{C.P.id === 'P-001' ? 'Anonymized Academic Demonstration Case' : DEMO_LABEL}.</b> {DISCLAIMER}
              </div>
              <IconBtn icon="X" s={14} label="Hide disclaimer banner" className="p-1" onClick={() => setBanner(false)} />
            </div>
          )}
          {!storageOk && (
            <div className="no-print bg-red-50 border-b border-red-200 text-red-900 text-sm px-4 py-2 flex gap-2">
              <Icon n="TriangleAlert" s={16} className="mt-0.5" />
              Browser storage is unavailable, so changes will be lost when this page is closed.
            </div>
          )}
          <main id="main" ref={mainRef} className="flex-1 p-3 sm:p-5 lg:p-6 min-w-0" tabIndex={-1}>
            <Boundary resetKey={page + pid} onHome={() => nav('dashboard')}>
              {C ? (
                <Page key={page + '|' + pid} />
              ) : (
                <Empty
                  icon="Building2"
                  title="No project available"
                  text="Create a project to start monitoring."
                  action={
                    <Btn
                      v="primary"
                      icon="Plus"
                      onClick={() =>
                        nav('projects', {
                          action: 'create',
                        })
                      }
                    >
                      Create project
                    </Btn>
                  }
                />
              )}
            </Boundary>
          </main>
          <footer className="no-print border-t border-line bg-white px-4 py-3 text-xs text-sub flex flex-col md:flex-row gap-1 md:items-center md:justify-between">
            <span className="flex items-center gap-2">
              <LogoMark size={18} />
              {'PMS \u2014 Project Monitoring System. '}
              {TAGLINE}
              {' Academic research prototype.'}
            </span>
            <span>{DEMO_LABEL}. Not an official record of any actual project.</span>
          </footer>
        </div>
      </div>
      {caPrefill && <CAFormModal prefill={caPrefill} onClose={() => setCaPrefill(null)} />}
      <Modal
        open={!!dlg}
        onClose={() => {
          dlg && dlg.resolve(false);
          setDlg(null);
        }}
        title={dlg ? dlg.title : ''}
        icon={dlg && dlg.danger ? 'TriangleAlert' : 'CircleHelp'}
        size="sm"
        footer={
          dlg && (
            <>
              <Btn
                onClick={() => {
                  dlg.resolve(false);
                  setDlg(null);
                }}
              >
                Cancel
              </Btn>
              <Btn
                data-autofocus
                v={dlg.danger ? 'dangerSolid' : 'primary'}
                onClick={() => {
                  dlg.resolve(true);
                  setDlg(null);
                }}
              >
                {dlg.ok || 'Confirm'}
              </Btn>
            </>
          )
        }
      >
        {dlg && <p className="text-sm leading-relaxed">{dlg.message}</p>}
      </Modal>
      <Toasts toasts={toasts} setToasts={setToasts} />
    </Ctx.Provider>
  );
}
export function Toasts({ toasts, setToasts }) {
  const m = {
    success: ['CircleCheck', '#16A34A', 'Success'],
    error: ['CircleX', '#DC2626', 'Error'],
    warning: ['TriangleAlert', '#F59E0B', 'Warning'],
    info: ['Info', '#1769AA', 'Information'],
  };
  return (
    <div
      className="no-print fixed bottom-4 right-4 left-4 sm:left-auto z-[60] flex flex-col gap-2 sm:w-[380px]"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const [ic, c, l] = m[t.type] || m.info;
        return (
          <div
            key={t.id}
            className="bg-white border border-line rounded-xl shadow-lg p-3 flex gap-2.5 items-start"
            style={{
              borderLeft: `4px solid ${c}`,
            }}
          >
            <Icon
              n={ic}
              s={20}
              style={{
                color: c,
              }}
            />
            <div className="flex-1 min-w-0">
              <div
                className="text-xs font-bold"
                style={{
                  color: c,
                }}
              >
                {l}
              </div>
              <div className="text-sm">{t.msg}</div>
            </div>
            <IconBtn
              icon="X"
              s={14}
              label="Dismiss notification"
              className="p-1"
              onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}
            />
          </div>
        );
      })}
    </div>
  );
}
