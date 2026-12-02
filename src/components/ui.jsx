/* PMS — Project Monitoring System. App context and shared UI components (icons, logo, badges, buttons, cards, modals, forms, tables, charts). */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as LR from 'lucide-react';
import * as RC from 'recharts';
import { ST, STATUS_HELP, TAGLINE, clamp, pct, pl, validDate } from '../lib/core';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
export const ICON_ALIAS = {
  GanttChartSquare: ['GanttChartSquare', 'SquareChartGantt', 'GanttChart', 'CalendarRange'],
  ChartNoAxesCombined: ['ChartNoAxesCombined', 'BarChart3', 'ChartColumn'],
  CircleCheck: ['CircleCheck', 'CheckCircle2', 'CheckCircle'],
  TriangleAlert: ['TriangleAlert', 'AlertTriangle'],
  CircleX: ['CircleX', 'XCircle'],
  CircleDashed: ['CircleDashed', 'Circle'],
  PhilippinePeso: ['PhilippinePeso', 'Banknote'],
  BarChart3: ['BarChart3', 'ChartColumn', 'BarChart'],
  Info: ['Info', 'CircleAlert'],
  PanelLeftClose: ['PanelLeftClose', 'ChevronsLeft'],
  PanelLeftOpen: ['PanelLeftOpen', 'ChevronsRight'],
  KanbanSquare: ['KanbanSquare', 'SquareKanban', 'Columns3', 'LayoutGrid'],
  Table2: ['Table2', 'Table'],
  CircleHelp: ['CircleHelp', 'HelpCircle'],
  FlaskConical: ['FlaskConical', 'Beaker'],
  ClipboardCheck: ['ClipboardCheck', 'ClipboardList'],
};
export function Icon({ n, s = 16, className = '', style, label }) {
  const names = ICON_ALIAS[n] || [n];
  let C = null;
  for (const x of names) {
    if (LR[x]) {
      C = LR[x];
      break;
    }
    if (LR.icons && LR.icons[x]) {
      C = LR.icons[x];
      break;
    }
  }
  if (!C)
    return (
      <span
        aria-hidden="true"
        className={`inline-block shrink-0 rounded-sm border-2 border-current opacity-60 ${className}`}
        style={{
          width: s * 0.8,
          height: s * 0.8,
          ...style,
        }}
      />
    );
  return (
    <C
      size={s}
      strokeWidth={2}
      className={`shrink-0 ${className}`}
      style={style}
      aria-hidden={label ? void 0 : 'true'}
      aria-label={label}
    />
  );
}
export function LogoMark({ size = 40, title = 'PMS logo' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={title} className="shrink-0">
      <rect x="0" y="0" width="48" height="48" rx="11" fill="#0B3A6E" />
      <path
        d="M10 38V16L22 9l12 7v22"
        fill="none"
        stroke="#F58220"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M6 38h26" stroke="#F58220" strokeWidth="3" strokeLinecap="round" />
      <rect x="14" y="18" width="11" height="3.2" rx="1.6" fill="#FFFFFF" />
      <rect x="17" y="24" width="12" height="3.2" rx="1.6" fill="#FFFFFF" opacity="0.85" />
      <rect x="14" y="30" width="7" height="3.2" rx="1.6" fill="#7DB9EA" />
      <circle cx="37" cy="36" r="8.5" fill="#1769AA" stroke="#FFFFFF" strokeWidth="2" />
      <path
        d="M33.2 36.2l2.6 2.6 5-5.4"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function Logo({ size = 40, light = false, tagline = false, compact = false }) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <LogoMark size={size} />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={`font-cond font-bold tracking-wide ${light ? 'text-white' : 'text-navy'}`}
            style={{
              fontSize: size * 0.55,
            }}
          >
            PMS
          </div>
          <div className={`text-xs truncate ${light ? 'text-blue-100' : 'text-sub'}`}>Project Monitoring System</div>
          {tagline && <div className={`text-xs font-semibold mt-0.5 ${light ? 'text-cst' : 'text-cst'}`}>{TAGLINE}</div>}
        </div>
      )}
    </div>
  );
}
export function StatusBadge({ st = 'gray', label, title, size = 'sm' }) {
  const m = ST[st] || ST.gray;
  const text = label || m.label;
  return (
    <span
      title={title || `${text}: ${STATUS_HELP[st] || ''}`}
      className={`inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap ${size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs'}`}
      style={{
        color: m.fg,
        background: m.bg,
        borderColor: m.bd,
      }}
    >
      <Icon
        n={m.icon}
        s={size === 'lg' ? 16 : 14}
        style={{
          color: m.dot,
        }}
      />
      {text}
    </span>
  );
}
export const SEV_ST = {
  critical: 'red',
  warning: 'yellow',
  info: 'blue',
};
export const SEV_LABEL = {
  critical: 'Critical',
  warning: 'Warning',
  info: 'Information',
};
export const caSt = (s) =>
  ({
    Completed: 'green',
    Overdue: 'red',
    Cancelled: 'gray',
    'For Review': 'blue',
    'In Progress': 'blue',
    Planned: 'gray',
    Open: 'yellow',
  })[s] || 'gray';
export const prioSt = (p) =>
  ({
    Critical: 'red',
    High: 'yellow',
    Medium: 'blue',
    Low: 'gray',
  })[p] || 'gray';
export function Chip({ children, tone = 'gray' }) {
  const t = {
    gray: 'bg-slate-100 text-slate-700 border-slate-200',
    blue: 'bg-sky2 text-brand border-blue-200',
    orange: 'bg-cstl text-orange-800 border-orange-200',
    navy: 'bg-navy text-white border-navy',
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${t}`}>
      {children}
    </span>
  );
}
export function Btn({ v = 'secondary', icon, children, className = '', size = 'md', ...rest }) {
  const vs = {
    primary: 'bg-brand text-white hover:bg-[#125a93] border-brand',
    navy: 'bg-navy text-white hover:bg-[#082d56] border-navy',
    orange: 'bg-cst text-white hover:bg-[#dc6f12] border-cst',
    secondary: 'bg-white text-ink hover:bg-pg border-line',
    ghost: 'bg-transparent text-ink hover:bg-slate-100 border-transparent',
    danger: 'bg-white text-red-700 hover:bg-red-50 border-red-300',
    dangerSolid: 'bg-red-600 text-white hover:bg-red-700 border-red-600',
  }[v];
  const sz = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm';
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${vs} ${sz} ${className}`}
      {...rest}
    >
      {icon && <Icon n={icon} s={16} />}
      {children}
    </button>
  );
}
export function IconBtn({ icon, label, onClick, className = '', s = 18, ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`inline-flex items-center justify-center rounded-lg p-2 text-ink hover:bg-slate-100 ${className}`}
      {...rest}
    >
      <Icon n={icon} s={s} />
    </button>
  );
}
export function Card({ title, icon, actions, children, className = '', bodyClass = 'p-4', desc, id }) {
  return (
    <section
      id={id}
      className={`bg-white border border-line rounded-xl shadow-[0_1px_2px_rgba(11,58,110,0.06)] ${className}`}
      aria-label={typeof title === 'string' ? title : void 0}
    >
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 font-cond text-[17px] font-semibold text-navy">
              {icon && <Icon n={icon} s={18} className="text-brand" />}
              {title}
            </h2>
            {desc && <p className="text-xs text-sub mt-0.5">{desc}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}
export function KPI({ icon, label, value, sub, s, onClick, tone = 'blue', children }) {
  const Tag = onClick ? 'button' : 'div';
  const accent = s ? ST[s.st].dot : tone === 'orange' ? '#F58220' : '#1769AA';
  return (
    <Tag
      type={onClick ? 'button' : void 0}
      onClick={onClick}
      className={`text-left bg-white border border-line rounded-xl p-3.5 flex gap-3 min-w-0 ${onClick ? 'hover:border-brand hover:shadow-sm cursor-pointer' : ''}`}
      style={{
        borderLeft: `4px solid ${accent}`,
      }}
      title={onClick ? `Select to view the records behind ${label}` : void 0}
    >
      <div
        className="rounded-lg p-2 h-fit"
        style={{
          background: s ? ST[s.st].bg : tone === 'orange' ? '#FFF1E6' : '#EAF4FC',
          color: accent,
        }}
      >
        <Icon n={icon} s={24} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium text-sub">{label}</div>
        <div
          className="font-cond text-[22px] leading-7 font-bold text-ink truncate"
          title={typeof value === 'string' ? value : void 0}
        >
          {value}
        </div>
        {sub && <div className="text-xs text-sub mt-0.5">{sub}</div>}
        {s && (
          <div className="mt-1.5">
            <StatusBadge st={s.st} label={s.label} />
          </div>
        )}
        {children}
      </div>
    </Tag>
  );
}
export function ProgressBar({ value, color = '#1769AA', label, planned }) {
  return (
    <div
      className="w-full min-w-[80px]"
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || 'Progress'}
    >
      <div className="relative h-2 rounded-full bg-slate-200 overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            width: `${clamp(value, 0, 100)}%`,
            background: color,
          }}
        />
        {planned != null && (
          <div
            className="absolute inset-y-0 w-0.5 bg-navy"
            style={{
              left: `${clamp(planned, 0, 100)}%`,
            }}
            title={`Planned ${pct(planned)}`}
          />
        )}
      </div>
    </div>
  );
}
export function Empty({ icon = 'FolderOpen', title, text, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4">
      <div className="rounded-full bg-sky2 p-4 text-brand mb-3">
        <Icon n={icon} s={36} />
      </div>
      <div className="font-semibold text-ink">{title}</div>
      {text && <p className="text-sm text-sub mt-1 max-w-md">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function Tabs({ tabs, value, onChange, label = 'Views' }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line mb-4 -mx-1 px-1">
      {tabs.map((t) => (
        <button
          key={t.k}
          role="tab"
          type="button"
          aria-selected={value === t.k}
          onClick={() => onChange(t.k)}
          className={`flex items-center gap-1.5 whitespace-nowrap px-3 py-2 text-sm font-semibold border-b-2 -mb-px ${value === t.k ? 'border-cst text-navy' : 'border-transparent text-sub hover:text-ink'}`}
        >
          {t.icon && <Icon n={t.icon} s={16} />}
          {t.label}
          {t.count != null && <span className="ml-1 rounded-full bg-slate-100 px-1.5 text-xs text-slate-700">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
export function PageHead({ icon, title, desc, actions, children }) {
  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 font-cond text-2xl font-bold text-navy">
            <Icon n={icon} s={24} className="text-cst" />
            {title}
          </h1>
          {desc && <p className="text-sm text-sub mt-1 max-w-3xl">{desc}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
export function DL({ items, cols = 2 }) {
  return (
    <dl className={`grid grid-cols-1 ${cols === 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2'} gap-x-6 gap-y-2 text-sm`}>
      {items.filter(Boolean).map(([k, v], i) => (
        <div key={i} className="flex justify-between gap-3 border-b border-dashed border-line py-1.5 min-w-0">
          <dt className="text-sub shrink-0">{k}</dt>
          <dd className="text-ink font-medium text-right min-w-0 break-words">{v == null || v === '' ? '\u2014' : v}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Notice({ tone = 'blue', icon = 'Info', children, className = '' }) {
  const t = {
    blue: 'bg-sky2 border-blue-200 text-[#0B3A6E]',
    orange: 'bg-cstl border-orange-200 text-orange-900',
    red: 'bg-red-50 border-red-200 text-red-900',
    yellow: 'bg-amber-50 border-amber-200 text-amber-900',
    green: 'bg-green-50 border-green-200 text-green-900',
  }[tone];
  return (
    <div className={`flex gap-2 rounded-lg border px-3 py-2 text-sm ${t} ${className}`}>
      <Icon n={icon} s={16} className="mt-0.5" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
export const modalStack = [];
export function Modal({ open, onClose, title, icon, children, footer, size = 'md', subtitle }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const idRef = useRef(Math.random().toString(36).slice(2));
  useEffect(() => {
    if (!open) return;
    const myId = idRef.current;
    modalStack.push(myId);
    const prev = document.activeElement;
    const el = ref.current;
    const t = setTimeout(() => {
      const f = el && el.querySelector('[data-autofocus], input:not([type=hidden]):not([disabled]), select, textarea');
      (f || el) && (f || el).focus();
    }, 30);
    const onKey = (e) => {
      if (modalStack[modalStack.length - 1] !== myId) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current && closeRef.current();
      }
      if (e.key === 'Tab' && el) {
        const fs = [
          ...el.querySelectorAll(
            'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea,[tabindex]:not([tabindex="-1"])',
          ),
        ].filter((x) => x.offsetParent !== null);
        if (!fs.length) return;
        const first = fs[0],
          last = fs[fs.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      const i = modalStack.indexOf(myId);
      if (i >= 0) modalStack.splice(i, 1);
      if (prev && prev.focus && document.contains(prev)) prev.focus();
    };
  }, [open]);
  if (!open) return null;
  const w = {
    sm: 'sm:max-w-md',
    md: 'sm:max-w-2xl',
    lg: 'sm:max-w-4xl',
    xl: 'sm:max-w-6xl',
  }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 no-print">
      <div
        className="absolute inset-0 bg-slate-900/50"
        onClick={() => closeRef.current && closeRef.current()}
        aria-hidden="true"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`relative bg-white w-full ${w} rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col outline-none`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 font-cond text-lg font-bold text-navy">
              {icon && <Icon n={icon} s={20} className="text-cst" />}
              <span className="truncate">{title}</span>
            </h2>
            {subtitle && <div className="text-xs text-sub mt-0.5">{subtitle}</div>}
          </div>
          <IconBtn icon="X" label="Close dialog" onClick={() => closeRef.current && closeRef.current()} />
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 bg-pg rounded-b-2xl">{footer}</div>
        )}
      </div>
    </div>
  );
}
export let fieldSeq = 0;
export function useFid(prefix = 'f') {
  const r = useRef(null);
  if (!r.current) r.current = `${prefix}-${++fieldSeq}`;
  return r.current;
}
export function FieldWrap({ id, label, req, err, hint, children, className = '' }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="block text-sm font-semibold text-ink mb-1">
        {label}
        {req && (
          <span className="text-red-600" aria-hidden="true">
            {' *'}
          </span>
        )}
        {req && <span className="sr-only">{' (required)'}</span>}
      </label>
      {children}
      {hint && !err && (
        <p id={`${id}-hint`} className="text-xs text-sub mt-1">
          {hint}
        </p>
      )}
      {err && (
        <p id={`${id}-err`} className="text-xs text-red-700 mt-1 flex items-center gap-1" role="alert">
          <Icon n="CircleX" s={14} />
          {err}
        </p>
      )}
    </div>
  );
}
export const inputCls = (err) =>
  `w-full rounded-lg border ${err ? 'border-red-500 bg-red-50' : 'border-line bg-white'} px-3 py-2 text-sm text-ink placeholder:text-slate-400`;
export function Input({ label, value, onChange, type = 'text', req, err, hint, className, prefix, ...rest }) {
  const id = useFid();
  return (
    <FieldWrap id={id} label={label} req={req} err={err} hint={hint} className={className}>
      <div className="relative">
        {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-sub">{prefix}</span>}
        <input
          id={id}
          type={type}
          value={value == null ? '' : value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!err}
          aria-describedby={err ? `${id}-err` : hint ? `${id}-hint` : void 0}
          className={`${inputCls(err)} ${prefix ? 'pl-7' : ''}`}
          {...rest}
        />
      </div>
    </FieldWrap>
  );
}
export function Select({ label, value, onChange, options, req, err, hint, className, placeholder, ...rest }) {
  const id = useFid();
  return (
    <FieldWrap id={id} label={label} req={req} err={err} hint={hint} className={className}>
      <select
        id={id}
        value={value == null ? '' : value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!err}
        className={inputCls(err)}
        {...rest}
      >
        {placeholder !== void 0 && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const v = typeof o === 'object' ? o.v : o;
          const l = typeof o === 'object' ? o.l : o;
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
    </FieldWrap>
  );
}
export function TextArea({ label, value, onChange, req, err, hint, className, rows = 3, ...rest }) {
  const id = useFid();
  return (
    <FieldWrap id={id} label={label} req={req} err={err} hint={hint} className={className}>
      <textarea
        id={id}
        rows={rows}
        value={value == null ? '' : value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!err}
        className={inputCls(err)}
        {...rest}
      />
    </FieldWrap>
  );
}
export function Check({ label, checked, onChange, err, hint }) {
  const id = useFid();
  return (
    <div>
      <label htmlFor={id} className="flex items-start gap-2 text-sm text-ink cursor-pointer">
        <input
          id={id}
          type="checkbox"
          checked={!!checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-line accent-[#1769AA]"
          aria-invalid={!!err}
        />
        <span>{label}</span>
      </label>
      {hint && <p className="text-xs text-sub mt-1 ml-6">{hint}</p>}
      {err && (
        <p className="text-xs text-red-700 mt-1 ml-6 flex items-center gap-1" role="alert">
          <Icon n="CircleX" s={14} />
          {err}
        </p>
      )}
    </div>
  );
}
export function SearchBox({ value, onChange, placeholder = 'Search', label = 'Search records', className = '' }) {
  const id = useFid('s');
  return (
    <div className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Icon n="Search" s={16} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sub" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-line bg-white pl-8 pr-3 py-2 text-sm"
      />
    </div>
  );
}
export function FilterSelect({ label, value, onChange, options, all = 'All' }) {
  const id = useFid('fl');
  return (
    <div className="flex items-center gap-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-sub whitespace-nowrap flex items-center gap-1">
        <Icon n="Filter" s={14} />
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm"
      >
        <option value="">{all}</option>
        {options.map((o) => {
          const v = typeof o === 'object' ? o.v : o;
          const l = typeof o === 'object' ? o.l : o;
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
    </div>
  );
}
export function Toolbar({ children }) {
  return <div className="flex flex-wrap items-center gap-3 mb-3">{children}</div>;
}
export function FormModal({
  open,
  onClose,
  title,
  icon,
  fields,
  initial,
  onSubmit,
  submitLabel = 'Save',
  validate,
  size = 'md',
  intro,
}) {
  const { toast } = useApp();
  const [v, setV] = useState(initial || {});
  const [errs, setErrs] = useState({});
  useEffect(() => {
    if (open) {
      setV(initial || {});
      setErrs({});
    }
  }, [open]);
  const set = (k, val) => {
    setV((o) => ({
      ...o,
      [k]: val,
    }));
    if (errs[k])
      setErrs((e) => {
        const n = {
          ...e,
        };
        delete n[k];
        return n;
      });
  };
  const submit = () => {
    const e = {};
    fields.forEach((f) => {
      if (f.type === 'section' || (f.show && !f.show(v))) return;
      const val = v[f.k];
      const empty = val === void 0 || val === null || String(val).trim() === '' || (f.type === 'checkbox' && !val);
      if (f.req && empty)
        e[f.k] = f.type === 'checkbox' ? `Tick this box to continue.` : `${f.label} is required. Enter a value to continue.`;
      else if (['number', 'peso'].includes(f.type) && !empty) {
        if (isNaN(Number(val))) e[f.k] = 'Enter a number using digits only (no commas or currency symbols).';
        else if (f.min != null && Number(val) < f.min) e[f.k] = `Enter a value of at least ${f.min}.`;
        else if (f.max != null && Number(val) > f.max) e[f.k] = `Enter a value no greater than ${f.max}.`;
      } else if (f.type === 'email' && !empty && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val))
        e[f.k] = 'Enter a valid email address, for example name@company.com.';
      else if (f.type === 'date' && !empty && !validDate(val)) e[f.k] = 'Enter a valid date.';
    });
    if (validate) Object.assign(e, validate(v) || {});
    setErrs(e);
    if (Object.keys(e).length) {
      toast('error', `Check ${pl(Object.keys(e).length, 'highlighted field')} and try again.`);
      return;
    }
    onSubmit(v);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      icon={icon}
      size={size}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn v="primary" icon="Save" onClick={submit}>
            {submitLabel}
          </Btn>
        </>
      }
    >
      {intro && <div className="mb-3">{intro}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.map((f) => {
          if (f.show && !f.show(v)) return null;
          const full = f.full || f.type === 'textarea' || f.type === 'section' || f.type === 'checkbox';
          const cls = full ? 'sm:col-span-2' : '';
          if (f.type === 'section')
            return (
              <div key={f.label} className="sm:col-span-2 pt-2 font-cond font-semibold text-navy border-b border-line pb-1">
                {f.label}
              </div>
            );
          if (f.type === 'select')
            return (
              <Select
                key={f.k}
                className={cls}
                label={f.label}
                req={f.req}
                err={errs[f.k]}
                hint={f.hint}
                value={v[f.k]}
                onChange={(x) => set(f.k, x)}
                options={typeof f.options === 'function' ? f.options(v) : f.options}
                placeholder={f.placeholder !== void 0 ? f.placeholder : 'Select\u2026'}
              />
            );
          if (f.type === 'custom')
            return (
              <div key={f.k} className={cls}>
                {f.render(v[f.k], (x) => set(f.k, x), errs[f.k], v)}
              </div>
            );
          if (f.type === 'textarea')
            return (
              <TextArea
                key={f.k}
                className={cls}
                label={f.label}
                req={f.req}
                err={errs[f.k]}
                hint={f.hint}
                value={v[f.k]}
                onChange={(x) => set(f.k, x)}
                rows={f.rows || 3}
              />
            );
          if (f.type === 'checkbox')
            return (
              <div key={f.k} className={cls}>
                <Check label={f.label} checked={v[f.k]} onChange={(x) => set(f.k, x)} err={errs[f.k]} hint={f.hint} />
              </div>
            );
          return (
            <Input
              key={f.k}
              className={cls}
              label={f.label}
              req={f.req}
              err={errs[f.k]}
              hint={f.hint}
              type={f.type === 'peso' ? 'number' : f.type || 'text'}
              prefix={f.type === 'peso' ? '\u20B1' : void 0}
              min={f.min}
              max={f.max}
              step={f.step || (f.type === 'peso' ? '1' : void 0)}
              value={v[f.k]}
              onChange={(x) => set(f.k, x)}
              placeholder={f.placeholder}
            />
          );
        })}
      </div>
    </Modal>
  );
}
export function Table({
  cols,
  rows,
  onRow,
  empty = 'No records match the current filters.',
  initialSort,
  caption,
  rowKey = 'id',
  maxH,
}) {
  const [sort, setSort] = useState(initialSort || null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const c = cols.find((x) => x.k === sort.k);
    if (!c) return rows;
    const val = (r) => (c.sort ? c.sort(r) : r[c.k]);
    return [...rows].sort((a, b) => {
      const x = val(a),
        y = val(b);
      if (x === y) return 0;
      if (x == null || x === '') return 1;
      if (y == null || y === '') return -1;
      return (x > y ? 1 : -1) * (sort.dir === 'asc' ? 1 : -1);
    });
  }, [rows, sort, cols]);
  const toggle = (k) =>
    setSort((s) =>
      s && s.k === k
        ? {
            k,
            dir: s.dir === 'asc' ? 'desc' : 'asc',
          }
        : {
            k,
            dir: 'asc',
          },
    );
  return (
    <div className="border border-line rounded-xl overflow-hidden bg-white">
      <div
        className="overflow-x-auto"
        style={
          maxH
            ? {
                maxHeight: maxH,
              }
            : void 0
        }
      >
        <table className="min-w-full text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-pg sticky top-0 z-[1]">
            <tr>
              {cols.map((c) => (
                <th
                  key={c.k}
                  scope="col"
                  aria-sort={sort && sort.k === c.k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                  className={`text-left font-semibold text-slate-700 px-3 py-2 whitespace-nowrap border-b border-line ${c.cls || ''}`}
                >
                  {c.nosort ? (
                    c.label
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggle(c.k)}
                      className="inline-flex items-center gap-1 hover:text-brand"
                      aria-label={`Sort by ${c.label}`}
                    >
                      {c.label}
                      <Icon
                        n={sort && sort.k === c.k ? (sort.dir === 'asc' ? 'ArrowUp' : 'ArrowDown') : 'ArrowUpDown'}
                        s={14}
                        className="text-slate-400"
                      />
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={cols.length} className="px-3 py-8 text-center text-sub">
                  <div className="flex flex-col items-center gap-2">
                    <Icon n="Search" s={28} className="text-slate-300" />
                    {empty}
                  </div>
                </td>
              </tr>
            )}
            {sorted.map((r, i) => (
              <tr
                key={r[rowKey] || i}
                onClick={onRow ? () => onRow(r) : void 0}
                onKeyDown={
                  onRow
                    ? (e) => {
                        if (e.key === 'Enter') onRow(r);
                      }
                    : void 0
                }
                tabIndex={onRow ? 0 : void 0}
                className={`border-b border-line last:border-0 ${onRow ? 'cursor-pointer hover:bg-sky2 focus:bg-sky2' : ''} ${i % 2 ? 'bg-[#FBFCFE]' : ''}`}
              >
                {cols.map((c) => (
                  <td key={c.k} className={`px-3 py-2 align-top ${c.tdCls || ''}`}>
                    {c.render ? c.render(r) : r[c.k] == null || r[c.k] === '' ? '\u2014' : r[c.k]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export const CHART_COLORS = {
  planned: '#94A3B8',
  actual: '#0B3A6E',
  blue: '#1769AA',
  orange: '#F58220',
  green: '#16A34A',
  yellow: '#F59E0B',
  red: '#DC2626',
  gray: '#94A3B8',
  light: '#7DB9EA',
};
export const CAT_COLORS = [
  '#0B3A6E',
  '#1769AA',
  '#F58220',
  '#16A34A',
  '#7DB9EA',
  '#F59E0B',
  '#8B5CF6',
  '#0EA5E9',
  '#DC2626',
  '#64748B',
  '#A16207',
  '#14B8A6',
];
export function ChartBox({ title, desc, height = 260, render, summary, icon = 'BarChart3', actions, className = '' }) {
  return (
    <Card title={title} icon={icon} desc={desc} actions={actions} className={className}>
      <figure aria-label={`${title}. ${summary || desc || ''}`} className="m-0">
        <div
          style={{
            width: '100%',
            height,
          }}
        >
          {RC ? (
            render()
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-sub border border-dashed border-line rounded-lg">
              Chart library could not load. The data is summarized below.
            </div>
          )}
        </div>
        {summary && <figcaption className="text-xs text-sub mt-2">{summary}</figcaption>}
      </figure>
    </Card>
  );
}
export const tickStyle = {
  fontSize: 11,
  fill: '#64748B',
};
export const tipStyle = {
  contentStyle: {
    borderRadius: 8,
    border: '1px solid #D6DEE8',
    fontSize: 12,
  },
};
export function SitePhoto({ seed: seed2 = 0, caption, className = '' }) {
  const v = seed2 % 4;
  return (
    <figure className={`m-0 ${className}`}>
      <svg
        viewBox="0 0 160 100"
        className="w-full rounded-lg border border-line"
        role="img"
        aria-label={`Illustrated placeholder for progress photograph: ${caption || ''}`}
      >
        <rect width="160" height="100" fill={['#DCEBF7', '#E6EEF5', '#EAF4FC', '#E2E8F0'][v]} />
        <rect x="0" y="80" width="160" height="20" fill="#CBD5E1" />
        <rect x="35" y={v === 3 ? 30 : 18} width="70" height={v === 3 ? 50 : 62} fill="#F8FAFC" stroke="#64748B" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <line key={i} x1="35" x2="105" y1={28 + i * 10} y2={28 + i * 10} stroke="#94A3B8" strokeWidth="0.8" />
        ))}
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x={45 + i * 20}
            y="18"
            width="6"
            height="62"
            fill={v === 0 && i === 1 ? '#F58220' : '#94A3B8'}
            opacity="0.8"
          />
        ))}
        {v !== 2 &&
          [0, 1, 2, 3].map((i) => (
            <line key={`s${i}`} x1={110 + i * 8} x2={110 + i * 8} y1="20" y2="80" stroke="#F58220" strokeWidth="1.5" />
          ))}
        {v !== 2 &&
          [0, 1, 2, 3, 4].map((i) => (
            <line key={`h${i}`} x1="108" x2="136" y1={24 + i * 13} y2={24 + i * 13} stroke="#F58220" strokeWidth="1" />
          ))}
        {v === 2 && <rect x="40" y="55" width="60" height="6" fill="#0B3A6E" opacity="0.7" />}
        <circle cx="20" cy="74" r="4" fill="#F58220" />
        <rect x="17" y="78" width="6" height="8" fill="#1769AA" />
      </svg>
      {caption && (
        <figcaption className="text-xs text-sub mt-1 truncate" title={caption}>
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
