# CPM Engine and Fragnet Generator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a tested CPM engine, schedule checks and a fragnet schedule generator to the existing PMS prototype, and publish a single-file build Hanny can test in the browser.

**Architecture:** The engine (`src/lib/cpm/`) and the generator (`src/lib/fragnets/`) are pure JavaScript modules with no React and no storage, covered by Vitest. `computeAll` in `src/lib/engine.js` calls the engine on every render, the same way it already derives statuses. Schedule-module UI consumes the results. A separate Vite config produces one self-contained HTML file for the artifact.

**Tech Stack:** React 18, Vite 5, Tailwind 3, Recharts 2.12.7, lucide-react 0.453.0, Vitest (new), vite-plugin-singlefile (new).

**Spec:** `docs/superpowers/specs/2026-12-02-cpm-engine-and-generator-design.md`. It cites `docs/briefs/PMS_CPM_Build_Brief.md` (§N), `docs/briefs/PMS_Fragnet_Generator_Brief.md` (§GN) and `docs/briefs/pms_fragnets_v0.1.json`. Executors read the spec and the section of the brief their task cites.

## Global Constraints

- Follow `CLAUDE.md`: `useApp()`, `guard` → `log` → `toast` on every write, `confirm({danger:true})` for destructive actions, `<StatusBadge>` (status never shown by color alone), Lucide icons via `<Icon n=…>`, brand tokens, Barlow fonts, `fmtD` for dates.
- Integer working-day math. Day 0 = project start. An activity with ES = 0 and duration 3 occupies working days 1–3 and has EF = 3 (§3.3). Comment this convention at the top of `cpm.js` and `calendar.js`.
- Link types are FS and SS only, with an integer lag ≥ 0. FF/SF links are reported as errors and never computed.
- Never clamp negative float. Show it in red.
- Never add, invent or change fragnet rates or durations. The JSON is the only source.
- Draft badge text, exactly: **"Draft rates – not yet reviewed"**. Interim-logic label, exactly: **"Interim logic, pending Hanny"**.
- The "not working yet" tag text, exactly: **"Not working yet"**.
- The two required demo scenarios in `CLAUDE.md` must keep working: the epoxy alert on A-011/PR-005, and the ₱70,000 overrun on C-03.
- `npm run build` must succeed, and `npm test` must pass at the end of every task.
- Commit at the end of every task, with a message ending in `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Start date or reporting date on a non-working day** (a Sunday or a holiday): the index snaps forward to the next working day, so the dates shown are never on a non-working day. (Task 1 test)
2. **Reporting date before the project start or after every activity has finished:** no crash. Not-started activities start at day 0 or later, and completed ones keep their actual dates. (Task 4 test)
3. **Project with zero activities, or one where every activity is deleted:** finish = 0, empty results, no errors, and the Schedule page shows its empty state. (Task 2 test, Task 7 manual check)
4. **Deleting an activity that others link to:** this gives a "missing activity" error. The Schedule page keeps the last valid CPM result with a banner, and doesn't crash. (Task 3 test, Task 7 last-valid-result logic)
5. **Wizard inputs that aren't valid numbers** (blank, negative, text, decimal crews): blank or 0 makes a 0-day milestone per §G4.2. Negative values, text and non-integer crews are refused with a message saying how to fix them. Duplicate level codes are refused. (Task 13 test, Task 15)

---

## File Structure

```
src/lib/cpm/
  calendar.js        working-day index <-> ISO date
  network.js         normalize, topological sort, cycle path
  checks.js          the 11 §5 checks
  cpm.js             computeCPM (no-progress + progress + target finish)
  baseline.js        baseline snapshot, float erosion
  migrate.js         db v1 -> v2 (Norbert interim logic, baselines)
src/lib/fragnets/
  library.js         validateLibrary, library store (own localStorage key)
  generator.js       instances, activities, internal links, durations
  links.js           level chains, scoped cross-links, wildcards
  regenerate.js      diff, userEdited protection, post-baseline add-only
src/data/pms_fragnets_v0.1.json   copy of docs/briefs/pms_fragnets_v0.1.json (seed)
src/components/NotYet.jsx
src/pages/schedule/  CpmColumns.jsx, CheckBadge.jsx, PredecessorEditor.jsx, Validation.jsx,
                     FragnetLibrary.jsx, GeneratorWizard.jsx
tests/cpm/*.test.js, tests/fragnets/*.test.js, tests/integration/*.test.js
vite.artifact.config.js
```

Existing files modified: `package.json`, `src/lib/engine.js`, `src/App.jsx`, `src/pages/Schedule.jsx`, `src/pages/Reports.jsx`, `src/pages/Testing.jsx`, plus small `NotYet` tags in `Documents.jsx`, `Cost.jsx`, `CorrectiveActions.jsx` and `Dashboard.jsx`.

---

### Task 1: Test runner and working-day calendar

**Files:**
- Modify: `package.json` (add `vitest` dev dependency and the script `"test": "vitest run"`)
- Create: `src/lib/cpm/calendar.js`
- Test: `tests/cpm/calendar.test.js`

**Interfaces:**
- Produces:
  - `makeCalendar({ workDays = [1,2,3,4,5,6], holidays = [] }) -> Calendar`. `workDays` uses JS `getUTCDay()` numbers (0 = Sun).
  - `isWorkDay(cal, iso) -> boolean`
  - `nextWorkDay(cal, iso) -> iso` (the date itself if it's a working day)
  - `indexOf(cal, startIso, iso) -> int`: the number of working days from `nextWorkDay(start)` up to but not including `nextWorkDay(iso)`. Negative if before the start.
  - `dateAt(cal, startIso, idx) -> iso`: the date of working-day index `idx` (0-based)
  - `startDate(cal, startIso, ES) = dateAt(ES)`, and `finishDate(cal, startIso, EF, dur)`, which returns `dateAt(EF-1)` when `dur > 0` and `dateAt(EF)` for milestones
  - `countWorkDays(cal, fromIso, toIso) -> int` (inclusive)
- All dates are ISO `YYYY-MM-DD` strings, handled in UTC to avoid timezone drift.

- [ ] **Step 1: Install Vitest.** Run `npm install` and then `npm install -D vitest@^2`. Add the `test` script.
- [ ] **Step 2: Write failing tests.**
  - `dateAt(monSat, '2026-03-02', 0) === '2026-03-02'` (a Monday)
  - With Mon–Sat, index 5 is `'2026-03-07'` (a Saturday) and index 6 is `'2026-03-09'` (Sunday is skipped)
  - With holidays `['2026-03-10']`: `dateAt(…, 7) === '2026-03-11'`
  - The brief's §11.1 calendar case: a 3-day activity starting Sat 2026-03-07 with holiday 2026-03-10 finishes `'2026-03-11'`. This tests `finishDate` with ES = `indexOf(start)` and EF = ES + 3.
  - Mon–Fri: `dateAt(monFri, '2026-03-02', 5) === '2026-03-09'`
  - `indexOf` round-trips with `dateAt` for idx 0..400
  - **(Review Focus 1)** A start on Sunday 2026-03-08 gives `dateAt(…, 0) === '2026-03-09'`, and `indexOf(cal, start, '2026-03-08') === 0`
  - `countWorkDays(monFri, '2026-03-02', '2026-03-13') === 10`
- [ ] **Step 3: Run** `npx vitest run tests/cpm/calendar.test.js`. Expect it to FAIL (module not found).
- [ ] **Step 4: Implement `calendar.js`.** Cache a date-by-index array per calendar for speed. The convention comment goes at the top.
- [ ] **Step 5: Run** the tests. Expect them to PASS.
- [ ] **Step 6: Commit** with the message `feat(cpm): add working-day calendar and vitest`.

### Task 2: CPM core (no progress)

**Files:**
- Create: `src/lib/cpm/network.js`, `src/lib/cpm/cpm.js`
- Test: `tests/cpm/cpm.test.js`

**Interfaces:**
- Consumes: the Task 1 calendar
- Activity input shape (engine-level, used by every later task):
  `{ id, name, durationWd, predecessors: [{ activityId, type: 'FS'|'SS', lagWd }], actualStart?, actualFinish?, percentComplete? }`
- Produces:
  - `topoSort(acts) -> { order: id[], cycle: id[] | null }`. `cycle` is the loop path, with the first id repeated at the end (`['A','B','A']`).
  - `computeCPM({ activities, calendar, projectStart, dataDate = null, targetFinish = null, nearCriticalWd = 5, checks = {} }) -> CpmResult`
  - `CpmResult = { ok: boolean, results: { [id]: { ES, EF, LS, LF, TF, FF, isCritical, isNearCritical, esDate, efDate, lsDate, lfDate, remainingWd } }, finish: int, finishDate: iso, anchor: 'computed'|'target', criticalPath: id[], errors: Issue[], warnings: Issue[] }`
  - `Issue = { code, severity: 'error'|'warning', ids: id[], message }`
  - Task 3 implements the checks. In this task, `computeCPM` calls `runChecks` from a stub `checks.js` that returns no issues.
- Algorithm: §3.3 steps 1–8 exactly. `criticalPath` = the critical activities in topological order, following critical links from a critical start.

- [ ] **Step 1: Write failing tests.**
  - **Network 1** (§11.1): A 3, B 2 (A FS), C 6 (A FS), D 1 (B FS), E 2 (C FS, D FS). Assert the full table: A 0/3/0/3 TF0 FF0 crit; B 3/5/6/8 TF3 FF0; C 3/9/3/9 TF0; D 5/6/8/9 TF3 FF3; E 9/11/9/11 TF0. `finish === 11`, `criticalPath` deep-equals `['A','C','E']`.
  - FS + lag: pour (3) → strip (1), FS + 7, gives strip ES = 10.
  - SS + lag: blockwork (10) → plaster (8), SS + 2, gives plaster ES = 2 and finish 10. Plaster FF = `finish − EF` = 0, and blockwork TF = 0.
  - Milestone: duration 0 after A (3) gives ES = EF = 3, and its date is `dateAt(3)`.
  - Cycle: A → B → A gives `ok === false`, `results` empty, and a `cycle` error naming `A → B → A`.
  - **(Review Focus 3)** No activities: `ok === true`, `finish === 0`, `results` `{}`.
  - Near-critical: with threshold 5, B (TF 3) gets `isNearCritical === true`.
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement** `topoSort` (Kahn's algorithm, then a DFS to extract the cycle path) and `computeCPM`'s no-progress path.
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit** with the message `feat(cpm): forward/backward pass, float, critical path`.

### Task 3: Schedule checks

**Files:**
- Create or replace: `src/lib/cpm/checks.js`
- Test: `tests/cpm/checks.test.js`

**Interfaces:**
- Produces: `runChecks(acts, { cpm?, largeLagWd = 10, materials = [], projectStartId?, projectFinishId? }) -> { errors: Issue[], warnings: Issue[] }`
  - Pre-CPM checks run without `cpm`. Post-CPM checks (material vs. late start, negative float) run when `cpm` results are passed. `computeCPM` calls both phases and merges the issues into its result.
  - `materials = [{ id, item, act, required }]`, the procurement `required` date
  - Generated activities that carry `{ quantity, rateUsed, crewsUsed }` are range-checked: warn if `durationWd` is outside `[ceil(q/(1.5·rate·crews)), ceil(q/(0.6·rate·crews))]` (§G2 `rangeCheckRule`)
- Issue codes and messages are the §5 table's wording, with the names filled in: `cycle`, `missing-link`, `unsupported-link`, `negative-value` (errors), and `open-start`, `open-end`, `large-lag`, `duration-range`, `out-of-sequence`, `material-after-ls`, `negative-float` (warnings).
- Open start/end: exempt the single activity with no predecessor that has the earliest ES, and the one with no successor that has the latest EF. If several qualify, exempt none and warn on all except the first by ID.

- [ ] **Step 1: Write failing tests.** One test per code, each building the smallest network that triggers it and asserting the `code`, the `severity` and the IDs in `ids`. Also:
  - errors make `computeCPM(...).ok === false`
  - warnings leave `ok === true`
  - **(Review Focus 4)** a predecessor pointing to a deleted id gives `missing-link`, naming the activity that has the link
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the whole suite and expect PASS.
- [ ] **Step 5: Commit** with the message `feat(cpm): schedule checks per brief §5`.

### Task 4: Progress, target finish, baseline

**Files:**
- Modify: `src/lib/cpm/cpm.js`
- Create: `src/lib/cpm/baseline.js`
- Test: `tests/cpm/progress.test.js`

**Interfaces:**
- Produces:
  - `computeCPM` with `dataDate` set follows D12 (the reporting date is the first day of remaining work, with retained logic):
    - **Completed:** ES = idx(actualStart), EF = idx(actualFinish) + 1, TF and FF = `null`, shown as "n/a"
    - **In progress:** ES = idx(actualStart), and remaining = `ceil(durationWd × (1 − pc/100))`. Remaining work starts at `max(idx(dataDate), FS/SS predecessor constraints)`, EF = remStart + remaining, LS = LF − remaining.
    - **Not started:** ES = `max(logic, idx(dataDate))`
  - `targetFinish` (ISO) set gives open-end LF = `indexOf(targetFinish) + 1` and `anchor = 'target'`
  - `snapshotBaseline(cpmResult) -> { finish, finishDate, acts: { [id]: { ES, EF, LS, LF, TF, FF, esDate, efDate } } }`
  - `floatErosion(baselineSnap, cpmResult) -> { [id]: number | null }` (baseline TF − current TF)

- [ ] **Step 1: Write failing tests** on network 1, with project start 2026-03-02 on Mon–Sat:
  - Data date = `dateAt(5)`, C has actualStart `dateAt(3)` and 50% complete: C remaining = 3, so C EF = 8. A is complete (actuals `dateAt(0)`..`dateAt(2)`), and B is not started. Assert B ES = 5, E ES = 8, finish = 10.
  - Data date = `dateAt(7)`, C at 20%: remaining = ceil(4.8) = 5, C EF = 12, finish 14. With `targetFinish = finishDate(11)`, E has TF = −3 and an `isCritical` `negative-float` warning (§11.1).
  - Float erosion, baseline (no progress) vs. that run: C erosion = 0 − (−3) = 3.
  - Retained logic: D in progress before B finishes means D's remaining work waits for B's EF, plus an `out-of-sequence` warning.
  - **(Review Focus 2)** Data date before the project start gives the same results as no progress. A data date after every activity is complete gives no crash, and TF is `null` everywhere.
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit** with the message `feat(cpm): progress recompute, target finish, baseline snapshot`.

### Task 5: Data migration (v1 → v2) with interim Norbert logic

**Files:**
- Create: `src/lib/cpm/migrate.js`
- Modify: `src/App.jsx` (`loadDB` accepts `version === 1` and runs `migrateDB`; `resetDemo` runs `migrateDB(seed())`)
- Test: `tests/cpm/migrate.test.js`

**Interfaces:**
- Consumes: `seed()` from `core.js`, plus the Task 1–4 modules
- Produces: `migrateDB(db) -> { db, report: [{ pid, actId, note }] }` (idempotent, and sets `db.version = 2`). Per project:
  - `calendar`: Mon–Fri `[1..5]` if no activity `ps`/`pf` in the project falls on a Saturday, otherwise Mon–Sat. `holidays: []`.
  - `nearCriticalThresholdWd: 5`, `largeLagWd: 10`, `targetFinish: project.finish`, `levels: []`, `generationInstances: []`, `interimLogic: true` (shows the label)
  - Per activity: `durationWd` = `ms ? 0 : countWorkDays(ps, pf)`, and `predecessors` from `pred`/`dep`, with the lag rule from D1:
    - FS lag = `idx(ps) − (idx(pred.pf) + 1)`
    - if that's negative, use SS with lag `idx(ps) − idx(pred.ps)`
    - if that's also negative, SS with lag 0, plus a report note
    - `percentComplete = actual`, `actualStart = as || null`, `actualFinish = af || null`
  - Then `project.baseline.cpm = snapshotBaseline(computeCPM(no progress))`, keeping the existing `date`/`by`
- Remove `crit` from migrated activities. (Task 6 removes the readers.)

- [ ] **Step 1: Write failing tests** on `migrateDB(seed())`:
  - Norbert `calendar.workDays` deep-equals `[1,2,3,4,5]`
  - the no-progress CPM of P-001 has `ok === true` and zero errors
  - every Norbert activity's `esDate` equals its original `ps`, and its `efDate` equals its original `pf`
  - `finishDate === '2027-01-29'`
  - A-011 `esDate === '2026-10-15'`
  - running `migrateDB` twice gives a deep-equal result
  - P-002 and P-003 also migrate with `ok === true`
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement** and wire it into `loadDB` and `resetDemo`.
- [ ] **Step 4: Run** `npm test`, then `npm run build`. Expect both to PASS.
- [ ] **Step 5: Commit** with the message `feat(cpm): migrate saved data to CPM model with interim Norbert logic`.

### Task 6: Engine inside `computeAll`, `crit` replaced

**Files:**
- Modify: `src/lib/engine.js` (`computeAll` and `buildWarnings:467`), `src/pages/Reports.jsx:363`, `src/pages/Schedule.jsx` (lines 142, 194, 219, 238, 446, 560, 824, 916, 1841)
- Test: `tests/integration/computeAll.test.js`

**Interfaces:**
- Consumes: `computeCPM`, `floatErosion`, `migrateDB`
- Produces on `C`:
  - `C.cpm` (the reporting-date run, `CpmResult`)
  - `C.cpmPlan` (the no-progress run)
  - `C.cpmBaseline` (`P.baseline.cpm` or `null`)
  - `C.erosion`
  - `C.forecastFinish` / `C.baselineFinish` (ISO)
  - each `C.acts[i]` gains `cpm: results[id]` (or `null`), `isCritical` and `isNearCritical`
- Last valid result: when `C.cpm.ok` is false, `computeAll` uses `P.lastValidCpm` (saved by the Schedule page after each ok run) and sets `C.cpmStale = true`
- Every `a.crit` read becomes `a.isCritical`. The manual "Critical activity" form field is removed. Status thresholds are unchanged.

- [ ] **Step 1: Write failing tests** with `computeAll(migrateDB(seed()).db, 'P-001', '2026-10-05')`:
  - `C.cpm.ok === true`
  - PR-005's procurement status is red, with the message "Structural epoxy is expected after the planned start of Column Jacketing — Level 3."
  - C-03's forecast is 2,070,000 and Over Budget
  - `C.acts.find(a => a.id === 'A-011').cpm` isn't null
  - `C.baselineFinish === '2027-01-29'`
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` and `npm run build`. Expect PASS.
- [ ] **Step 5: Commit** with the message `feat(cpm): compute CPM in computeAll; engine decides criticality`.

### Task 7: Schedule UI (table, form, Gantt, checks, finish line)

**Files:**
- Create: `src/pages/schedule/CpmColumns.jsx`, `CheckBadge.jsx`, `PredecessorEditor.jsx`
- Modify: `src/pages/Schedule.jsx` (the table, activity form, Gantt, baseline approval at 260–287, and header)

**Interfaces:**
- Consumes: `C.cpm`, `C.cpmBaseline`, `C.erosion`, `C.cpmStale`, `a.cpm`
- Behavior (§6.1–6.3, D16):
  - **Table columns:** ES, EF, LS, LF (as dates), TF, FF, Baseline TF, Float erosion and a Critical / Near-critical tag. A "Columns" menu hides or shows them, and the choice is remembered in `localStorage` (wrapped in try/catch). Negative TF is shown in red text with a minus sign.
  - **Activity form:** edits `durationWd` (integer ≥ 0) and predecessors through `PredecessorEditor` (rows of activity select, FS/SS, lag ≥ 0). It no longer edits `ps`/`pf`. Validation messages say how to fix the problem.
  - **Gantt:** current bars from `esDate`→`efDate`. Critical bars and links in red. A thin trailing float bar of TF working days. Baseline bars from `ps`/`pf`. Filters: All / Critical only / Critical + near-critical.
  - **Header:** "Forecast finish: <date> (baseline <date>, +N working days)", plus the `CheckBadge`. The badge reads "Schedule check: clean", "N warnings" or "N errors", and opens a list where each issue links to its activity.
  - A banner appears when `C.cpmStale` is true: "Schedule has errors. Showing the last valid result." When the project has `interimLogic`, a chip reads "Interim logic, pending Hanny".
  - **Approve baseline** stores `baseline.cpm = snapshotBaseline(C.cpm)` and rewrites every activity's `ps`/`pf` from `esDate`/`efDate`, keeping `guard`, `log` and `toast`.
  - After each ok run, the page saves `P.lastValidCpm` (only when it changed).

- [ ] **Step 1: Implement** the components and the changes to `Schedule.jsx`.
- [ ] **Step 2: Run** `npm run build`. Expect it to succeed.
- [ ] **Step 3: Manual check** in `npm run dev` as Project Manager:
  - On P-001, the critical activities are red on the Gantt, and the A-011 dates are 15 Oct–4 Dec 2026.
  - Adding A-011 as a predecessor of A-010 makes the badge show 1 error and the stale banner appear. Removing it clears both.
  - Deleting an activity that others link to doesn't crash the page.
  - An empty project shows its empty state.
  - The Dashboard epoxy alert and the Cost ₱70,000 overrun are still present.
  - The console is clean.
- [ ] **Step 4: Commit** with the message `feat(schedule): float columns, CPM Gantt, check badge, duration/link editing`.

### Task 8: Validation tab

**Files:**
- Create: `src/pages/schedule/Validation.jsx`
- Modify: `src/pages/Schedule.jsx` (add a tab `k: 'validation'`, labelled "CPM validation")
- Test: `tests/cpm/validationCsv.test.js`

**Interfaces:**
- Produces: `toValidationCsv(cpmResult, activities) -> string`, exported from `Validation.jsx`'s sibling `src/lib/cpm/validationCsv.js`
  - Columns: `ID,Name,Duration (wd),Predecessors,ES,EF,LS,LF,TF,FF,Critical,ES date,EF date,LS date,LF date`
  - Predecessors as `A FS+0; B SS+2` (the same text form as §6.5)
- The UI shows the network used, a switch "Show reporting-date run" (off by default, per D13), the calendar and anchor used, and an "Export CSV" button (`saveFile`).

- [ ] **Step 1: Write a failing test:** the network 1 CSV row for B is `B,…,2,A FS+0,3,5,6,8,3,0,No,…`
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement** `toValidationCsv` and the tab.
- [ ] **Step 4: Run** `npm test` and `npm run build`. Expect PASS.
- [ ] **Step 5: Commit** with the message `feat(schedule): CPM validation tab with CSV export`.

### Task 9: "Not working yet" tags, then publish milestone 1

**Files:**
- Create: `src/components/NotYet.jsx`, `vite.artifact.config.js`
- Modify: `package.json` (add `vite-plugin-singlefile` and the script `"build:artifact": "vite build --config vite.artifact.config.js"`, which outputs `dist-artifact/index.html`), `.gitignore` (add `dist-artifact`), `Schedule.jsx`, `Documents.jsx`, `Cost.jsx`, `CorrectiveActions.jsx`, `Dashboard.jsx`, `App.jsx` (login page)

**Interfaces:**
- Produces:
  - `<NotYet note?="…" />`: an orange `cst` chip with the text "Not working yet" and a tooltip (`note`, defaulting to "Planned. Not built in this version.")
  - `<NotYetButton …btnProps note />`: a disabled `Btn` with the chip and `aria-disabled`
- Where they go:
  - `NotYetButton` for the new "Import MS Project XML", "Export MS Project XML", "Print A3 Gantt" and "Learn suggestions" buttons
  - `NotYet` chips next to the simulated uploads (Documents, Cost attachments, CA evidence), the MS Project/Excel sample import in `ImportSchedule` (CSV stays working), and demo sign-in
- Change nothing else on those pages.

- [ ] **Step 1: Implement**, then run `npm run build` and `npm run build:artifact`. Check that `dist-artifact/index.html` exists, is under 16 MB, and has no external script URLs other than fonts.
- [ ] **Step 2: Manual check:** open `dist-artifact/index.html` directly in the browser pane. Sign in as PM. The Schedule page works and the tags show.
- [ ] **Step 3: Commit** with the message `feat: not-working-yet tags and single-file artifact build`.
- [ ] **Step 4: Publish milestone 1** as a private artifact (controller step, not an implementer step).

### Task 10: Fragnet library import and validation

**Files:**
- Create: `src/data/pms_fragnets_v0.1.json` (an exact copy of the briefs file), `src/lib/fragnets/library.js`
- Test: `tests/fragnets/library.test.js`

**Interfaces:**
- Produces:
  - `validateLibrary(json) -> { ok, errors: string[] }`, with every §G2.5 rule and messages that name the fragnet and code
  - `libraryFromJson(json) -> Library = { versions: [{ version, importedAt, status: 'draft' }], current: version, fragnets: [{ …G2.2, libraryVersion, reviewed: false, reviewedBy: null, reviewedAt: null, activities: […G2.3] }], crossLinks: […G2.4] }`
  - `loadLibrary() / saveLibrary(lib) / resetLibrary()`, using the browser-storage key `pms-fragnet-library-v1` (wrapped in try/catch, falling back to the seed JSON, per D14)
  - `editRate(lib, fragnetId, code, { ratePerCrewDay?, defaultCrews? }, user) -> Library`, which creates a new version string `0.1-draft.N`
  - `markReviewed(lib, fragnetId, user) -> Library`

- [ ] **Step 1: Write failing tests** (§G8.1):
  - the seed gives `ok` with 30 fragnets, 152 activities and 23 cross-links
  - each of these broken copies is refused with a message containing the offending code: a duplicate code, an unknown predecessor, an `FF` link, lag −1, a deleted `sampleQuantities` key, and a cycle J1 ↔ J2
  - `editRate` creates a new version and leaves the original fragnet's other fields unchanged
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit** with the message `feat(fragnets): library import with validation and versioned store`.

### Task 11: Generator core

**Files:**
- Create: `src/lib/fragnets/generator.js`
- Test: `tests/fragnets/generator.test.js`

**Interfaces:**
- Produces:
  - `buildInstances({ library, selection }) -> Instance[]`, where `selection = [{ fragnetId, levels?: code[], labelled?: [{ key, label, levelTag? }], quantities: { [instanceKey]: {key: number} }, crews: { [instanceKey]: { code: n } }, wetArea?: { [instanceKey]: bool } }]`
  - `Instance = { instanceKey, fragnetId, levelId|null, label, quantities, crews, wetArea }`. Instance keys follow §G4.1: `P`, a level code, or a labelled key.
  - `generateActivities(library, instances) -> { activities: EngineActivity[], notApplicable: id[] }`
    - IDs follow `{fragnetId}:{code}@{instanceKey}`, and names follow `{name} — {level or label}`
    - each activity has a `wbsGroup` (the fragnet name), the §G3 source fields (`sourceFragnetId`, `sourceCode`, `instanceKey`, `libraryVersion`, `quantity`, `unit`, `crewsUsed`, `rateUsed`, `generated: true`) and `basis` for fixed activities
    - duration follows §G4.2: rate activities use `max(1, ceil(q/(rate·crews)))`, and q = 0 or blank gives a 0-day milestone in `notApplicable`
    - internal links are copied within the instance

- [ ] **Step 1: Write failing tests** (§G8.2):
  - for each of the 30 fragnets, one instance with the sample quantities and default crews, no cross-links, run through `computeCPM` with a project start of 2026-03-02 on Mon–Sat: `finish` equals the §G8.2 table (data-driven test, table copied verbatim)
  - the F11-CJK spot check: J1 0–6, J2 1–9, J3 9–10, J4 10–15, J5 15–26, J6 26–28, J7 29–30 with TF 5, J8 28–35, `criticalPath` = J1 → J2 → J3 → J4 → J5 → J6 → J8
  - the F20-CHB spot check: W1 0–1, W2 1–14, W3 4–12 with TF 2, W4 at 14–14
  - J1 quantity 0 gives a milestone, and J4 is still linked
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit** with the message `feat(fragnets): generator core (instances, activities, durations)`.

### Task 12: Level chains, cross-links, wildcards, report

**Files:**
- Create: `src/lib/fragnets/links.js`
- Modify: `src/lib/fragnets/generator.js` (add `generate()`)
- Test: `tests/fragnets/links.test.js`

**Interfaces:**
- Produces:
  - `generate({ library, levels: code[], selection, crossLinkOff?: string[] }) -> { activities, links: { internal, chain, cross, wildcard }, report: { instances, activityCount, linkCounts, skipped: [{ link, reason }], notApplicable, draft: boolean } }`. The links are already merged into `activities[].predecessors`.
  - Scope rules follow §G4.3 exactly. The wildcard rules follow §G4.4 exactly, with start and end activities defined as in §G4.4.
  - `crossLinkOff` holds the IDs of suggested links the user unticked. A link's ID is `` `${from}>${to}` ``.

- [ ] **Step 1: Write failing tests** (§G8.3):
  - levels L1, L2, and the fragnets F01-MOB, F03-HACK (L1, L2), F13-EPX (L1, L2), F11-CJK (L1, L2), F30-TNC and F02-DEMOB with sample quantities give 47 activities and 69 links, with no check errors
  - `finish === 84`
  - `criticalPath` matches the §G8.3 list (map IDs to codes)
  - the §G8.3 table rows (EP5@L1, EP5@L2, J4@L1, J1@L2, J8@L2, TC1@P, D4@P) match ES/EF/LS/LF/TF
  - when F13-EPX isn't selected, its cross-links appear in `report.skipped` and there's no error
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit** with the message `feat(fragnets): level chains, scoped cross-links, wildcards, report`.

### Task 13: Regeneration, baseline protection, input validation

**Files:**
- Create: `src/lib/fragnets/regenerate.js`
- Test: `tests/fragnets/regenerate.test.js`

**Interfaces:**
- Produces:
  - `validateSelection({ levels, selection }) -> string[]` (empty means ok). It enforces Review Focus 5:
    - quantities are blank or numbers ≥ 0
    - crews are integers ≥ 1
    - level codes are unique and non-empty
    - each message says how to fix the problem
  - `planRegeneration(existingActs, generated, { baselined: boolean }) -> { add: [], update: [], keep: [], remove: [], blocked: [] }`
    - `userEdited` activities are always in `keep`
    - when `baselined` is true, only `add` is allowed, and any change or removal goes to `blocked`
  - `rangeWarning(rate, libraryRate) -> boolean`: true outside 0.6×–1.5×

- [ ] **Step 1: Write failing tests** (§G8.4 + Review Focus 5):
  - a user-edited activity isn't overwritten
  - after the baseline, only adding is allowed
  - `rangeWarning(4.7, 8)` is true and `rangeWarning(6, 8)` is false
  - quantity −1, quantity "abc", crews 1.5 and duplicate level codes "L1, L1" each give a message
  - blank quantity is accepted (it becomes a milestone)
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit** with the message `feat(fragnets): regeneration rules and input validation`.

### Task 14: Fragnet library screen

**Files:**
- Create: `src/pages/schedule/FragnetLibrary.jsx`
- Modify: `src/pages/Schedule.jsx` (add a tab `k: 'library'`, labelled "Fragnet library")

**Behavior (§G5.1, §G7, D3, D14):**
- Fragnets are listed by category. Each card shows:
  - the draft badge "Draft rates – not yet reviewed" (or "Reviewed by X on date")
  - the activities table (code, name, mode, unit, rate, crew, default crews, or the fixed duration with its `basis` as a tooltip)
  - predecessors, notes and the cross-links involving the fragnet
- The library-level `status` text is shown at the top.
- Administrator and PM get "Edit rate" (through `FormModal`, showing a range warning) and "Mark reviewed". Both use `guard('schedule','a')`, `log` and `toast`. Other roles see read-only cards.
- A "Reset library" button uses `confirm({danger:true})` and is Administrator only.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `npm run build` and `npm test`. Expect PASS.
- [ ] **Step 3: Manual check:**
  - as PM, edit the J1 rate to 4: a range warning shows, and the version becomes `0.1-draft.1`
  - "Reset demo data" keeps the edit
  - as Client / Viewer, there are no edit buttons
- [ ] **Step 4: Commit** with the message `feat(fragnets): library screen with draft badges and review`.

### Task 15: Generator wizard, then publish milestone 2

**Files:**
- Create: `src/pages/schedule/GeneratorWizard.jsx`
- Modify: `src/pages/Schedule.jsx` (a "Generate schedule" button that opens the wizard), `src/pages/Projects.jsx` only if needed to show the new project

**Behavior (§G5.2–G5.4, D17):**
- The six steps follow §G5.2. Step 1 also asks for the new project's name, start date and calendar (Mon–Sat by default). Levels are entered bottom to top.
- In step 4, sample quantities are pre-filled and each field is marked "Sample" until edited. Crews can be edited, and the range warning shows for rates.
- In step 5, the preview shows the activity count, the duration of each instance, and the cross-links as checkboxes. The draft badge shows if any selected fragnet is unreviewed.
- Generate: `validateSelection`, then `generate`, then a new project with `levels`, `generationInstances` and the activities. Each activity's `ps`/`pf` comes from the no-progress CPM dates. The app switches to the new project and shows the generation report in a modal.
- The activity detail panel shows the source fragnet, instance, quantity, rate used and crews for generated activities.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `npm run build` and `npm test`. Expect PASS.
- [ ] **Step 3: Manual check:**
  - rebuild the §G8.3 two-level retrofit in the wizard: the report shows 47 activities and 69 links, and the Schedule header shows the finish = start + 84 working days
  - Norbert's activities are unchanged
- [ ] **Step 4: Run** `npm run build:artifact` and repeat the manual check on the single file.
- [ ] **Step 5: Commit** with the message `feat(fragnets): generator wizard creating draft projects`.
- [ ] **Step 6: Republish the artifact** (milestone 2) to the same URL (controller step).
