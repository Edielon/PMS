# CLAUDE.md — PMS (Project Monitoring System)

Context for Claude Code when working in this repository.

## What this is

PMS ("Plan. Monitor. Control.") is a Master of Engineering research prototype by Hanny Creselle Gravino (University of Southeastern Philippines), for the thesis *"Development and Evaluation of Web-Based Software for Schedule, Cost, and Procurement Monitoring among Small Construction Contractors."*

It is a front-end-only React app: no backend, no database, no API keys. All data lives in `localStorage` under the key `pms-demo-data-v1`. The demonstration case is the anonymized **Six-Storey Norbert Building Retrofitting Project** (`P-001`), plus two fictional projects.

- Full original requirements: `docs/SPEC.md` (35 sections — the source of truth for features).
- Original layout sketch: `docs/wireframe.png`.
- Research proposal PDF describing the system: `docs/PMS_Research_Proposal_Gravino.pdf`.
- The original single-file build that was demonstrated: `standalone/pms-prototype.html` (opens directly in a browser; uses CDN libraries).

## Commands

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production build into dist/
npm run preview   # serve dist/
```

There is no test suite yet. Verify changes by running the app and clicking through the affected pages (see "Checking your work").

## Stack

React 18 · Vite 5 · Tailwind CSS 3 · Recharts 2.12.7 · lucide-react 0.453.0 (the only icon set — do not add emojis or other icon libraries).

## Structure

```
src/
  main.jsx                 entry (no StrictMode — see note below)
  App.jsx                  LoginPage, GlobalSearch, App shell, Toasts, NAV + PAGES routing, loadDB/persistence
  index.css                Tailwind directives + focus, print and reduced-motion styles
  lib/core.js              formatters, ST status meta, ROLES/PERMS/canDo, domain constants, EVAL, seed()
  lib/engine.js            status engine: plannedPct, procStatus, schedStatus, costStatusOf, caEffective,
                           sCurve, computeAll, buildWarnings, buildNotifs
  components/ui.jsx        Ctx/useApp, Icon, LogoMark/Logo, StatusBadge, Btn, Card, KPI, Modal, FormModal,
                           Table, ChartBox, SitePhoto, form controls
  pages/                   one file per module (Dashboard, Schedule, Cost, Procurement, Risks,
                           CorrectiveActions, Documents, Notifications, Projects, Users, History,
                           Evaluation, Testing, Settings, Help, Reports)
```

Dependency direction: `core` → `engine` → `ui` → `pages` → `App`. `Dashboard.jsx` also exports shared helpers used by other pages (`REF_PAGE`, `RecLink`, `recordName`, `refOf`, `byCategory`, `monthlyCost`).

## How the app works

### State and the context API
`App` holds one `db` object (projects, activities, procurements, costs, delayCosts, risks, actions, documents, users, audit, evaluations, tests, settings, session, notifRead, reportApprovals). Every render derives `C = computeAll(db, pid, reportingDate)` — all statuses are **computed, never stored**.

Pages get everything through `useApp()`:
- `db`, `C`, `session`, `setSession(patch)`, `rd` (reporting date)
- `update(fn)` — mutate a deep clone of `db` (`update(d => { d.costs.push(...) })`)
- `log(action, module, record, prev, next)` — audit trail entry
- `toast(type, msg)`, `confirm({title, message, ok, danger}) → Promise<bool>`
- `can(module, act)` / `guard(module, act)` — permission check (`guard` also shows an error toast). Acts: `v c e a d x`.
- `nav(page, intent)`, `intent`, `clearIntent()`, `openRec({type, id})`, `openCA(prefill)`, `saveFile(name, data)`, `resetDemo()`

**Intents**: navigation can carry a one-shot instruction (`{open: id}`, `{action: 'add'}`, `{tab}`, `{folder}`, `{type}`) that the target page consumes in a `useEffect` and then clears. This is why `main.jsx` does not use `React.StrictMode` (double effects would replay intents).

### Status rules (from the spec — keep thresholds exact)
- **Schedule**: green = within 5 pts of planned; yellow = 6–10 pts behind, due ≤ 7 days below 90%, or linked material unconfirmed; red = > 10 pts behind, planned finish passed while incomplete, or critical material late / expected after planned start; gray = not started and start date not reached. Planned % is linear from planned start to finish.
- **Cost**: forecast/revised ≤ 95% Within Budget; ≤ 100% Budget Warning; > 100% Over Budget. Forecast = actual + committed + estimate to complete + approved delay costs. Committed = manual commitments + open (uninvoiced) PO amounts.
- **Procurement**: red if required date passed undelivered, expected after linked activity's planned start, or rejected; yellow if expected after or within 2 days of required date, required ≤ 7 days and unconfirmed, required ≤ 14 days and not ordered, or long-lead order-by date within 7 days.
- **Overall** = worst of the three module statuses, with a sentence naming the causes.
- Status is never shown by color alone: always use `<StatusBadge>` (label + icon + tooltip).

### Integration (the core research feature)
- Procurement item ↔ activity (`act`) and ↔ cost code (`costId`).
- Issuing a PO adds its amount to committed cost; recording the invoice (`invoiceProc` in `Cost.jsx`, one per PO) moves it to actual.
- Delayed activities can record delay costs (pending → approved adds to forecast).
- Any alert can create a corrective action via `openCA(prefill)`.

### Required demo scenarios (must keep working)
1. *Column Jacketing — Level 3* (A-011, start 15 Oct 2026) needs *Structural epoxy* (PR-005, required 12 Oct, expected 18 Oct) → procurement **Critical**, activity **Delayed**, message "Structural epoxy is expected after the planned start of Column Jacketing — Level 3.", recommendation "Confirm expedited delivery or revise the activity sequence."
2. *Structural repair materials* (C-03): revised ₱2,000,000, actual ₱1,550,000, committed ₱520,000 → forecast ₱2,070,000, **Over Budget**, "Forecast cost exceeds the revised budget by ₱70,000."

Default reporting date is `2026-10-05`. Seed data changes require Settings → Reset demo data (or clearing `localStorage`) to show up.

## Conventions
- Brand colors are Tailwind tokens: `navy #0B3A6E`, `brand #1769AA`, `sky2 #EAF4FC`, `cst #F58220` (orange), `cstl #FFF1E6`, `pg #F5F7FA`, `line #D6DEE8`, `ink #1F2937`, `sub #64748B`. Status colors live in `ST` in `core.js`.
- Fonts: Barlow (body, `font-sans`) and Barlow Semi Condensed (headings/numbers, `font-cond`).
- Icons: `<Icon n="Truck" s={16} />` — names are Lucide component names; sizes 16 (buttons/tables), 18–20 (nav), 24 (cards). `ICON_ALIAS` in `ui.jsx` handles renamed icons.
- Formatting: `fmtD` → "15 Oct 2026", `peso` → "₱1,234,567", `pct`, `pts`. Dates are ISO `YYYY-MM-DD` strings internally.
- Forms: prefer `FormModal` with a field schema; validation messages must say how to fix the problem.
- Every write should call `guard(...)` first, `log(...)` after, and `toast(...)` to confirm. Destructive actions use `confirm({ danger: true })`.
- Accessibility: visible labels on fields, `aria-label` on icon buttons, focusable rows, charts with a text `summary`.
- Keep the anonymization disclaimer (`DISCLAIMER`, `DEMO_LABEL`) visible where it is today.

## Checking your work
After changes: `npm run build` must succeed, then in `npm run dev` sign in as Project Manager and confirm the dashboard shows the epoxy alert, the Cost page shows the ₱70,000 overrun, every sidebar page and tab opens without the "This page could not be displayed" error boundary, and the browser console is clean. Test role restrictions by switching to Client / Viewer.

## Known limitations / good next steps
- `import * as LR from 'lucide-react'` bundles every icon (~1.7 MB JS). Replacing it with an explicit icon map would shrink the bundle a lot.
- Files were generated from the compiled prototype, so some JSX is denser than hand-written code; refactor freely.
- File uploads are simulated (name and size only). MS Project / Excel import shows sample rows; only CSV is parsed.
- No real authentication or multi-user sync (by design for the prototype). A backend (e.g. Supabase or a small Node API) would be the next step for real use.
