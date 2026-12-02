# CPM Engine and Fragnet Generator: Design

**Date:** 2026-12-02
**Branch:** `feat/cpm-engine-and-generator`
**Source briefs (the detailed spec):**
- [`docs/briefs/PMS_CPM_Build_Brief.md`](../../briefs/PMS_CPM_Build_Brief.md): the "main brief", cited as §N
- [`docs/briefs/PMS_Fragnet_Generator_Brief.md`](../../briefs/PMS_Fragnet_Generator_Brief.md): the "generator brief", cited as §GN
- [`docs/briefs/pms_fragnets_v0.1.json`](../../briefs/pms_fragnets_v0.1.json): the draft fragnet library

Where this document and a brief disagree, this document wins for this round of work, and the difference is listed under "Decisions".

## 1. Intent

Hanny's thesis adviser semi-approved PMS (Project Monitoring System) on one condition: it must compute the **critical path and float**. This round builds the engine that does that, plus the fragnet generator that creates schedules from a library of reusable work packages. The goal is something Karl and Hanny can **test now**: run the engine, see float and the critical path, generate schedules, and compare the results with hand calculation and MS Project.

The engine must be *provably correct*. The thesis claims zero computation errors, so every result is backed by a test that uses the briefs' worked examples.

## 2. Goals

1. **CPM engine** (§3): forward and backward pass, ES/EF/LS/LF, total and free float, critical and near-critical flags, FS/SS links with lag ≥ 0, a Mon–Sat calendar with holidays, and recompute at the reporting date from actuals and percent complete (§3.5). Baseline float and float erosion.
2. **Schedule checks** (§5): all 11 checks, with errors that block CPM and warnings that don't. A "Schedule check" badge with a list.
3. **Data model** (§3.2, §G3): the new activity, project and library fields. Saved browser data in the old format is upgraded automatically on load.
4. **Schedule UI** (§6.1–6.3): float columns the user can hide, critical activities and links in red on the Gantt, trailing float bars, "Critical only" and "Critical + near-critical" filters, baseline vs. forecast project finish, and the check badge. Status is never shown by color alone.
5. **Validation page** (§11.3): a table of ES/EF/LS/LF/TF/FF per activity for one project, with CSV export, for comparison with Hanny's hand computation and MS Project or ProjectLibre.
6. **Fragnet generator** (§G10 steps 1–6): library import with every §G2.5 validation, a library screen with draft badges, the generator core, level chains, scoped cross-links and wildcards, the generation report, the wizard, and protection on regenerate and after baseline.
7. **Automated tests** for all of the above (§11.1 and §G8.1–G8.4).

## 3. Non-goals (this round)

These remain in the briefs' scope for later. They are **not built now**:

- Logins, Supabase, server-side roles and the audit log written by the database (§9)
- Float-based status rules, procurement late-start integration and delay-cost suggestions (§4). The existing status rules stay as they are.
- MS Project XML (MSPDI) import and export (§7)
- PDF reports, the A3 Gantt and the Critical Path & Float report (§6.4)
- PWA and offline sync (§10)
- Learn / adaptive rates (§8.4, §G6), paste from Excel (§6.5) and receipt scanning (§12)

## 4. Anti-goals

These would make the work a failure even if it ran:

- CPM results that differ from the briefs' fixtures by even one day
- Rates or durations invented or changed by the builder. Library rates come only from the JSON.
- Breaking any existing prototype feature or either required demo scenario (the epoxy alert, the ₱70,000 overrun)
- A button that looks functional but silently does nothing. Unbuilt features must say so.
- Negative float clamped to zero or hidden

## 5. Constraints

- Extend the existing React 18 + Vite 5 + Tailwind 3 app. Don't rebuild it. Follow `CLAUDE.md` conventions: `useApp()`, `guard` / `log` / `toast`, `StatusBadge`, Lucide icons only, brand tokens.
- Data stays in browser storage (`localStorage`), as in the prototype.
- All engine and generator logic is **pure functions** with no React and no storage, so it can be unit-tested.
- Integer working-day math: day 0 = project start, and an activity with ES = 0 and duration 3 occupies working days 1–3 with EF = 3 (§3.3). Calendar conversion happens only at the edge.
- FS and SS only. FF and SF are reported as errors and never computed.

## 6. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **A. Pure JS modules inside the existing app (`src/lib/cpm/`, `src/lib/fragnets/`), tested with Vitest** | Fits the existing stack and build. Vitest shares Vite's config, so there's no extra tooling. | **Chosen** |
| B. A separate engine package (e.g. TypeScript in a monorepo) | Stronger types, but adds a build step and a second toolchain for a single-app project. | Rejected: overhead with no thesis benefit |
| C. Compute CPM on a server or in the database | Needs the backend we're deliberately not building yet. Breaks offline demo mode. | Rejected: conflicts with the non-goals |

## 7. Design

### 7.1 Modules

```
src/lib/cpm/
  calendar.js     working-day index <-> ISO date (Mon–Sat default, holidays), count working days
  network.js      normalize activities/links, topological sort, cycle detection (returns the loop path)
  checks.js       the 11 §5 checks -> { errors[], warnings[] }
  cpm.js          computeCPM({ activities, calendar, projectStart, dataDate, nearCriticalWd })
                    -> { results: {id: {ES,EF,LS,LF,TF,FF,isCritical,isNearCritical, dates}}, finish, criticalPath, errors, warnings }
  baseline.js     snapshot baseline values, float erosion
  migrate.js      upgrade old saved data (single pred -> predecessors[], dates -> durationWd)
src/lib/fragnets/
  library.js      validateLibrary(json) per §G2.5 -> { ok, errors[] }; load into library store
  generator.js    generate({ library, levels, instances, crossLinkSelection }) -> { activities, links, report }
  wildcards.js    §G4.4 start/end activity rules
```

`computeCPM` runs the checks first. If there are errors, it returns no results, and the UI keeps the last valid result with a banner (§5).

### 7.2 Data model

- **Activity:** keep all existing fields and add the §3.2 fields (`durationWd`, `predecessors[]`, `actualStart`, `actualFinish`, baseline copies) plus the §G3 source fields for generated activities. The prototype's `as`, `af` and `actual` fields map onto `actualStart`, `actualFinish` and `percentComplete`. **Computed values are not stored.** They are derived on every render, as the prototype already does for statuses. Only the baseline snapshot is stored.
- **Project:** `calendar { workDays, holidays[] }`, `nearCriticalThresholdWd` (5), `largeLagWd` (10), `levels[]` (bottom to top), `generationInstances[]`.
- **Library:** `fragnetLibrary { versions[], fragnets[], crossLinks[] }`, seeded from `pms_fragnets_v0.1.json` with every fragnet `reviewed: false`.
- The prototype's manual `crit` flag is **replaced** by the engine's `isCritical` wherever criticality is displayed.

### 7.3 UI

- **Schedule module:** new float columns that can be hidden, Gantt changes (§6.2), filters, the check badge and list, and a forecast vs. baseline finish line.
- **Schedule → "Generate schedule":** the §G5.2 wizard.
- **Schedule → "Fragnet library":** the §G5.1 screen with draft badges, notes and bases.
- **Testing page or a new "CPM validation" tab:** the validation table and CSV export.
- **"Not working yet" tag:** one shared `NotYet` component (a badge plus a tooltip explaining it). It goes on:
  - new placeholder buttons for planned features: "Import MS Project XML", "Export MS Project XML", "Print A3 Gantt", "Learn suggestions"
  - existing simulated features: file uploads, the sample-only MS Project/Excel import (the CSV import still works), and demo sign-in

  Existing pages that already work in demo mode (Cost, Procurement, Risks and others) are **not** tagged. They aren't connected to the engine, but they work.

## 8. Decisions (calls made until Karl or Hanny says otherwise)

| # | Decision | Why | Brief ref |
|---|---|---|---|
| D1 | **Norbert demo logic is interim** (approved by Karl). The Norbert project uses a **Mon–Fri** calendar, because all of Hanny's dates fall Monday–Friday. Mon–Sat stays the default for new projects. `durationWd` = working days from the planned start to the planned finish, inclusive. Each activity keeps its single existing predecessor. Lag = the working-day gap that reproduces Hanny's planned start. Where an FS link would need a negative lag (the activity overlaps its predecessor, as 16 of the 33 do), it becomes **SS + lag** reproducing her start date. The app shows the label "Interim logic, pending Hanny". | The engine needs a network to run on. This reproduces Hanny's own dates exactly and invents nothing. Hanny's real logic (open item #5) and her confirmation of the calendar replace it. | §14 #5 |
| D2 | Remaining duration = **round up** of duration × (1 − % complete / 100). Percent complete is **entered**, as in the prototype. | The brief's suggestion | §3.5, §14 #7 |
| D3 | Only Administrator and Project Manager can edit library rates and mark a fragnet reviewed. | The brief's suggestion | §G11 #2 |
| D4 | Levels run bottom to top only. | The brief's default. Top-down is an open item. | §G11 #4 |
| D5 | The large-lag warning threshold is 10 working days, editable per project. | The brief's value | §5 |
| D6 | Computed CPM values are derived on every render, not stored. Baseline values are stored. | Matches the prototype's "computed, never stored" pattern and avoids stale data | §3.2 says "stored per run". This is a deliberate deviation. |
| D7 | Holidays start as an empty list that the user can edit. No Philippine holidays are pre-filled. | Avoids inventing data. Hanny or the PM adds them. | §3.1 |
| D8 | The "project start" for the working-day index is the project's start date, or the earliest planned start if none is set. | The brief doesn't define it for imported or prototype data. | §3.3 |
| D9 | Vitest is added as a dev dependency, along with `npm test`. | The prototype has no test runner. | §11 |
| D10 | **Backward-pass anchor:** each project has an optional `targetFinish`. When it is set, activities with no successor get LF = `targetFinish`, which is how negative float arises. When it is not set, LF = the computed finish. The validation page shows which anchor was used. | Under §3.3 alone, total float can never go negative, yet §3.4 and §11.1 expect negative float. The project's contract finish pre-fills `targetFinish`. | §3.3, §3.4 |
| D11 | **Baseline:** approving a baseline stores a snapshot of the current CPM run (ES/EF/LS/LF/TF/FF per activity, plus the finish). Seeded and migrated projects get a baseline computed from a no-progress run. "Baseline finish" = that snapshot's finish. | The seed has no per-activity snapshot, and float erosion needs one. | §3.2, §3.5 |
| D12 | **Progress convention:** the reporting date is the *first day of remaining work*, so remaining work starts at the reporting date's working-day index. **Retained logic:** an in-progress activity's remaining work still waits for an unfinished FS predecessor, and the out-of-sequence check warns about it. Completed activities show their actual dates, and their float is shown as "n/a". | The brief doesn't specify this. Retained logic is the common scheduling-tool default and keeps the network honest. | §3.5 |
| D13 | The **validation page** shows the no-progress network by default, for comparison with hand calculation, and has a switch to show the reporting-date run. | Hand calculation and a fresh MS Project file have no progress. | §11.3 |
| D14 | **Library storage:** the library is kept under its own browser-storage key, separate from the demo data. "Reset demo data" doesn't touch Hanny's review marks or rate edits, and the library has its own reset. Rate edits create a **new library version**. Schedules keep their `rateUsed` snapshot. | Prevents losing review work by accident. Uses the same version model as §G6. | §G3, §G6 |
| D16 | **Source of truth** (approved by Karl): `durationWd` + `predecessors` are the input, and the activity form edits those instead of dates. The existing `ps`/`pf` fields become the **baseline planned dates**. They are written from the engine's early dates when a baseline is approved, so the existing status rules, S-curve and procurement checks keep working unchanged. The Gantt shows current (forecast) bars next to baseline bars. | Avoids two sets of dates disagreeing on screen. | §3.2, §6.2 |
| D17 | **Generator output** (approved by Karl): "Generate schedule" creates a **new draft project**, so existing projects such as Norbert are untouched. Adding to an existing project is allowed only after its baseline, to add new instances (§G4.6). Generated IDs (`F11-CJK:J1@L3`) work everywhere an activity ID is accepted, including procurement and cost links. | Keeps the demo case safe and matches §G4.6. | §G4.2, §G4.6 |
| D18 | **MS Project XML stays planned** (approved by Karl). It's kept in scope for later and not built now. Its buttons show the "Not working yet" tag. | Useful for importing existing schedules and for thesis validation, but not needed to test the engine. | §7 |
| D19 | **Hanny's test copy:** the app is built as a single self-contained HTML file and published as a private claude.ai artifact, so Hanny can enter data and test the engine and generator without installing anything. It's republished at each milestone. Data is saved in her own browser. | Karl asked for a hands-on preview for Hanny. | §0.6 |
| D15 | Engine `isCritical` replaces the manual `crit` flag **everywhere**, including dashboard alerts (`buildWarnings`). The manual "Critical" checkbox is removed from the activity form. Procurement's own `critical` (material) flag is unchanged. | One source of truth. The thresholds in the status rules are unchanged. Only the input that decides which activities are critical changes. | §3.3 |

## 9. Testing

- **Engine unit tests:** §11.1 network 1 (exact table), FS+lag, SS+lag, cycle, missing link, FF/SF, milestone, a calendar span over Sunday and a holiday, progress recompute at 50% with float erosion, and negative float.
- **Check tests:** one per §5 check.
- **Library tests:** §G8.1, where the v0.1 file loads with 30/152/23, and the six broken copies are each refused with a clear message.
- **Generator tests:** §G8.2, with all 30 single-fragnet finishes and the F11-CJK and F20-CHB spot checks. §G8.3, the two-level retrofit: 47 activities, 69 links, finish 84, the listed critical path and the ES/EF/LS/LF/TF table. §G8.4 behavior tests.
- **Migration test:** the prototype seed upgrades with no check errors, and both required demo scenarios still show.
- **Manual check (per `CLAUDE.md`):** `npm run build` passes, every page opens, and the console is clean.

Tests for the engine and the library must pass before any UI work starts.

## 10. Left to the builder

- Exact component layout and wording of the new UI, within `CLAUDE.md` conventions
- Internal function signatures beyond those named in §7.1
- How generated activities appear in the WBS (grouped under the fragnet name, per §G4.2)
- The CSV column order on the validation page

## 11. Open items (unchanged, owned by Karl or Hanny)

From the main brief §14: #2 the deadline, #3 the adviser's expectations, #4 the database move, #5 the Norbert logic (D1 is interim), #6 rates, #7 status wording and rounding (D2), #8 the daily cost rate.
From the generator brief §G11: #1 the rate review, #2 the editing roles (D3), #3 the Learn thresholds, #4 the level order (D4), #5 the Norbert quantities.
