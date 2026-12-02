# PMS: CPM + "Generate → Check → Learn" Build Brief

**Project:** PMS (Project Monitoring System), a web-based schedule, cost and procurement monitoring tool for small construction contractors
**Owner of the thesis:** Hanny Creselle Gravino (Master of Engineering, University of Southeastern Philippines)
**Builder:** Karl, working with Claude Code
**Brief date:** December 2, 2026
**Status:** Ready to build. Items marked **OPEN** must be confirmed before or during the build.

---

## 0. Read this first (for Claude Code)

1. **Do not rebuild PMS.** A working prototype already exists. Extend it, and don't break existing features (dashboard, 12 reports, 6 roles, procurement workflow, audit trail, evaluation forms).
2. **Existing stack:** React single-page app, Tailwind CSS, Recharts, Lucide icons. Data is currently stored in the browser's local storage.
3. **OPEN: where the prototype code lives** (local folder, GitHub repo or a Claude artifact). Karl to provide it. Inspect the code and data model before writing anything.
4. **Why this work exists:** the thesis adviser semi-approved the proposal on one condition. PMS must include **critical path and float analysis.** The proposal's Section 1.5 currently *excludes* "critical-path computation with float analysis". That exclusion is being removed, so the feature is now core scope.
5. **Build in small steps with tests.** After each milestone, run the tests and show Karl what changed before moving on.
6. **Keep an offline "demo mode"** that still works from local storage with the demo data, as a backup for the thesis defense if the internet fails.

---

## 1. The design in one picture

```
GENERATE  →  CHECK  →  COMPUTE (CPM)  →  MONITOR  →  LEARN
scope +      auto       forward/          float-based    actual vs planned
work         schedule   backward pass,    status,        durations →
packages     audit      float, critical   alerts,        suggested
(or import              path              delay cost     productivity rates
MS Project XML)                                          (PM approves)
```

- **Generate:** build a schedule from the scope using reusable work packages, or import one from MS Project XML.
- **Check:** automatically audit the schedule for logic errors before CPM runs.
- **Compute:** CPM (ES, EF, LS, LF, total float, free float, critical path).
- **Monitor:** use float in the status rules, alerts and the procurement–schedule–cost link.
- **Learn:** compare actual vs planned durations and suggest better productivity rates. A human approves every change.

**Accuracy claim we are building toward:** zero computation errors (validated CPM math), zero undetected logic errors (automatic checks), and estimating error that is *reduced over time*, not zero. Do not claim zero error on duration estimates.

---

## 2. Scope and priority

| Priority | Feature | Section |
|---|---|---|
| **MUST** (adviser's condition) | CPM engine: ES, EF, LS, LF, total float, free float, critical path | §3 |
| **MUST** | Float-based schedule status rules | §4 |
| **MUST** | Automatic schedule checks | §5 |
| **MUST** | Schedule UI: float columns, critical path on Gantt, critical filter, project finish (baseline vs forecast) | §6 |
| **MUST** | Procurement integration: material date vs activity **late start** | §4.3 |
| **MUST** | Recompute on progress at each reporting date | §3.5 |
| **MUST** | Automated tests, plus a validation harness for comparing with hand calculation and MS Project | §11 |
| SHOULD | MS Project XML (MSPDI) import and export | §7 |
| SHOULD | Schedule generator from work packages × quantities | §8 |
| SHOULD | Supabase backend: real login, server-side role rules, multi-user | §9 |
| SHOULD | PWA: installable, offline viewing, queued updates | §10 |
| SHOULD | Print-quality PDF reports and A3 Gantt export | §6.4 |
| COULD | Adaptive productivity rates ("Learn") | §8.4 |
| COULD | Paste-from-Excel into activity table | §6.5 |
| COULD (optional, not evaluated in thesis) | Receipt scanning (printed receipts, OCR in browser, user confirms) | §12 |
| OUT OF SCOPE | Resource leveling, PERT/probabilistic scheduling, FF and SF link types in the engine, native .mpp reading, live MS Project/Primavera sync, machine learning models, full offline editing with conflict merging, accounting/payroll | — |

---

## 3. CPM engine

### 3.1 Default settings (the "template")

These defaults apply to every project. Items marked "Setting" are editable per project in Settings.

| # | Item | Default | Editable? |
|---|---|---|---|
| 1 | Relationship types | **FS and SS, each with an optional lag** (lag in working days, ≥ 0) | Fixed in engine |
| 2 | Calendar | **Mon–Sat working days + editable holiday list** | Setting |
| 3 | Float types | **Total float and free float** | Always computed |
| 4 | Float basis | **Baseline float and current float**, plus float erosion (baseline − current) | Always shown |
| 5 | Near-critical threshold | **5 working days** | Setting |
| 6 | Delay → cost | **Suggested delay cost, PM approves** | Setting (on/off) |
| 7 | Recompute | **At every reporting date**, from actuals + remaining duration | Always on |

### 3.2 Data model additions (per activity)

Add the following to the existing activity record. Keep the existing fields.

- `durationWd`: duration in working days (integer ≥ 0; 0 = milestone)
- `predecessors`: list of `{ activityId, type: "FS" | "SS", lagWd: integer ≥ 0 }`
- `actualStart`, `actualFinish` (dates, optional)
- `percentComplete` (0–100), which already exists for progress
- Computed and stored per run: `ES, EF, LS, LF, totalFloat, freeFloat, isCritical, isNearCritical`
- Baseline copy of the computed values, saved when the baseline is approved: `baselineES … baselineTotalFloat`

Per project:

- `calendar`: working weekdays (default Mon–Sat) and `holidays: [dates]`
- `nearCriticalThresholdWd` (default 5)
- `dailyTimeRelatedCost` (₱ per working day, used for delay-cost suggestions)
- `delayCostSuggestions: on | off` (default on)

### 3.3 Algorithm

Use a **working-day index**: day 0 = project start. All math is done in integer working days, then converted to calendar dates through the project calendar. Convention: **ES/EF are the start/end of the working-day index.** An activity with ES = 0 and duration 3 has EF = 3 and occupies working days 1–3. Document the convention in code comments and keep it consistent.

1. **Topological sort** of activities by predecessor links. If there's a cycle, stop and report it as a check error (§5). Never compute on a cyclic network.
2. **Forward pass**, in topological order:
   - FS link: candidate ES = EF(pred) + lag
   - SS link: candidate ES = ES(pred) + lag
   - ES = max(candidates, or project start / data date rule in §3.5)
   - EF = ES + duration
3. **Project finish** = max(EF) over all activities.
4. **Backward pass**, in reverse topological order. Activities with no successors get LF = project finish.
   - Successor linked by FS: candidate LF = LS(succ) − lag
   - Successor linked by SS: candidate LS = LS(succ) − lag, so candidate LF = that LS + duration
   - LF = min(candidates), and LS = LF − duration
5. **Total float** = LS − ES (equivalently LF − EF)
6. **Free float** = min over successors of:
   - FS: ES(succ) − lag − EF(this)
   - SS: ES(succ) − lag − ES(this)
   - For activities with no successors: project finish − EF
7. **Critical** = total float ≤ 0. **Near-critical** = 0 < total float ≤ threshold.
8. Convert all working-day indexes to calendar dates with the project calendar (skip non-working weekdays and holidays).

### 3.4 Required engine behaviors

- Must be a **pure function** (input: activities + calendar + data date; output: computed values + errors), so it can be unit-tested without the UI.
- Must report, not crash, on: cycles, links to missing activities, negative durations or lags, and FF/SF links (unsupported).
- Negative total float is possible after progress (the project is forecast to finish late against a target). Show it clearly in red. Don't clamp it to zero.

### 3.5 Recompute on progress (data date = reporting date)

At each run, using the reporting date (the existing top-bar reporting date) as the **data date**:

- **Completed activities** (`actualFinish` set): use actual dates. They don't move.
- **In-progress activities** (`actualStart` set, not finished): remaining duration = round-up of duration × (1 − percentComplete/100). ES for the remaining work = data date, so EF = data date + remaining duration.
- **Not-started activities**: ES cannot be earlier than the data date.
- Current float = from this run. Baseline float = from the approved baseline. Float erosion = baseline total float − current total float.

**OPEN (confirm with Hanny):** the rounding rule for remaining duration (round up is suggested) and whether percent complete is entered or derived.

---

## 4. Status rules and integration

### 4.1 Schedule activity status (replaces the schedule row of proposal Table 3)

Keep the existing progress-based conditions, and add float. Evaluate in this order, and the most severe applies.

- **Red, Delayed:**
  - the forecast delay exceeds total float, so the project finish moves; or
  - a critical activity (TF ≤ 0) is behind plan; or
  - any existing red condition (more than 10 points behind plan, planned finish passed while incomplete, critical material late or expected after the activity's **late start**)
- **Yellow, At Risk:**
  - the delay uses float but stays within it; or
  - the activity is near-critical (0 < TF ≤ threshold); or
  - any existing yellow condition (6–10 points behind, due within 7 days at below 90%, linked material not yet confirmed)
- **Green, On Track:** enough float remains and the existing green condition is met
- **Gray, Not Started:** unchanged

Cost and procurement status rules stay as in the proposal (Table 3), except for §4.3.

**OPEN (confirm with Hanny):** the exact wording and thresholds of the combined rules before they go into Chapter 3.

### 4.2 Overall project status

This is unchanged (the most severe of schedule, cost and procurement). Add a line to the dashboard banner: **"Forecast finish: <date> (baseline <date>, +N working days)."**

### 4.3 Procurement → schedule integration

Currently the material's expected delivery is compared with the activity's **planned start**. Change it to:

- Expected delivery after the planned start but on or before the **late start** → **Yellow** (uses float). The message names how many days of float are used.
- Expected delivery after the **late start** → **Red**. Show the **number of working days the project finish moves**.

Example message:
> "Structural epoxy is expected 3 working days after the planned start of Column Jacketing — Level 3. The activity has N days of total float: project finish is / is not affected."

Fill N from the engine. Do not hard-code it.

### 4.4 Delay → cost suggestion

When a recompute moves the forecast project finish later than the previous run, and the setting is on:

- Suggest a delay cost = days moved × project `dailyTimeRelatedCost`
- It goes to the existing delay-cost approval flow. **The PM must approve** before it reaches the forecast. Never add it automatically.

---

## 5. Automatic schedule checks ("Check")

These run before every CPM computation. They're modelled on the idea of the DCMA 14-Point Schedule Assessment (an industry schedule-quality checklist). We use our own subset below, so don't claim full DCMA compliance.

| Check | Severity | Message to user (plain language) |
|---|---|---|
| Circular logic (cycle) | **Error**, CPM blocked | "These activities depend on each other in a loop: A → B → C → A. Remove one link." |
| Link to a missing activity | **Error** | "Activity X links to an activity that no longer exists." |
| Unsupported link type (FF/SF) | **Error** | "FF/SF links are not supported. Convert to FS or SS." |
| Negative duration or lag | **Error** | "Duration/lag cannot be negative." |
| Open start (no predecessor, not the project start) | Warning | "X has no predecessor. Link it so the schedule shows what it waits for." |
| Open end (no successor, not the project finish) | Warning | "X has no successor. Delays to X won't show on the project finish." |
| Large lag (> 10 working days, configurable) | Warning | "Long lag on X → Y. Check whether this should be a separate activity." |
| Duration outside the typical range for its work package (generated schedules) | Warning | "X is much longer/shorter than usual for this type of work." |
| Out-of-sequence progress (successor started before an FS predecessor finished) | Warning | "Y started before X finished, although X → Y is finish-to-start." |
| Material required date after the activity's late start | Warning | "Material for X is planned to arrive after X's latest allowable start." |
| Negative total float | Warning | "X has negative float: the project is forecast to finish late." |

- Errors block the CPM run for that project, and the last valid result stays visible with a banner.
- Warnings never block.
- Show a **"Schedule check: clean / N warnings / N errors"** badge in the Schedule module, linking to the list.

---

## 6. Schedule UI

### 6.1 Activity table

Add these columns: ES, EF, LS, LF (as dates), Total Float, Free Float, Baseline TF, Float Erosion, and a Critical / Near-critical tag. Let the user hide them.

### 6.2 Gantt

- Draw critical activities in red, with critical links highlighted.
- Show total float as a thin trailing bar after each activity.
- Add filters: "Critical only" and "Critical + near-critical".
- Show baseline bars (existing) alongside current bars.

### 6.3 Status must not use color alone

Keep the proposal's rule: every status has a text label and an icon.

### 6.4 Printing and export

- **A3 landscape Gantt** in PDF, with sensible page breaks, the activity names repeated on each page, and a legend.
- Make sure the existing 12 reports print cleanly to PDF. Add a **Critical Path & Float report**: critical activities, near-critical activities, float erosion, and forecast vs baseline finish.

### 6.5 (COULD) Paste from Excel

Paste rows into the activity table: name, duration, predecessors in a simple text form (e.g. `A FS+0; B SS+2`).

---

## 7. MS Project XML import/export (SHOULD)

- **Import:** MS Project desktop users save their file as **XML (MSPDI format)**. PMS parses it **in the browser** (no server) and reads tasks, WBS, durations, predecessors with link type and lag, calendar and baseline.
- **Export:** write MSPDI XML that MS Project desktop can open.
- **Link types:** MSPDI encodes the predecessor link type as a number. **Verify the mapping of type codes (FF/FS/SF/SS) and the lag units against Microsoft's MSPDI documentation before coding. Don't assume.** On import, FF/SF links trigger the §5 "unsupported link" error, and the user converts them.
- **Not included:** native `.mpp` reading. It needs a Java server (the MPXJ library). Users choose "Save As → XML" in MS Project instead.
- **Validation use:** the same network can be exported to MS Project, computed there, and compared with PMS (§11.3).

---

## 8. Schedule generator ("Generate") (SHOULD) and learning ("Learn") (COULD)

### 8.1 Work package (fragnet) library

A work package is a short reusable chain of activities, for example:

- *Column jacketing (per level):* surface prep / chipping → rebar → formwork → concrete pour → curing → form stripping
- Others to be defined with Hanny (e.g. CHB wall per floor, slab repair, epoxy injection, mobilization, roofing)

Each activity in a package stores:

- name, unit of work (e.g. m³, m², pcs), **productivity rate** (units per crew-day), default crew count
- internal links (FS/SS + lag)
- typical duration range (used by the §5 range check)

**Draft library available:** `pms_fragnets_v0.1.json` has 30 fragnets and 152 activities, with suggested cross-links. `PMS_Fragnet_Library_v0.1.md` is the readable version of the same data. Load it as seed data. Its rates are **draft planning assumptions, not from an official standard**, so show a "Draft rates – not yet reviewed" badge until Hanny marks each fragnet as reviewed. **Do not add or change rates yourself.** Rate changes come from Hanny or from the Learn step with PM approval.

### 8.2 Generating a schedule

The user enters: building levels, and which packages apply to which levels/elements with their quantities. The generator then:

1. Copies each package per level or element
2. Links the copies in sequence (e.g. L1 jacketing → L2 jacketing) with the user's chosen sequencing rule
3. Duration = ceil(quantity ÷ (productivity rate × crew))
4. Runs the §5 checks, then the §3 CPM engine
5. The user can edit anything afterwards. Generated schedules are a starting point.

### 8.3 Template storage

Packages are **data** (database rows or JSON), not code, so new ones can be added without a rebuild.

### 8.4 Adaptive rates ("Learn") (COULD)

- When activities finish, store the actual duration against its package activity type and quantity.
- Compute the actual productivity per package activity (simple average or weighted recent average) once there are at least N samples (**OPEN**, suggest 3).
- Suggest: "Actual column jacketing productivity is X% lower than the template rate. Update the rate?" **The PM approves.** Nothing changes automatically.
- No machine learning model. Explainable statistics only.

---

## 9. Backend: Supabase (SHOULD)

**Why:** real login, permissions enforced on the server, multi-user (site phone + office laptop), real file storage.

- Postgres tables mirror the existing data model: projects, users/roles, activities, links, calendars, cost items, transactions, procurement items, risks, actions, documents, audit log, work packages.
- **Supabase Auth** for login. Map the 6 existing roles (Administrator, Project Manager, Project Engineer, Cost Controller/QS, Procurement Officer, Client/Viewer) to the proposal's Appendix C permission matrix.
- **Row Level Security** on every table, enforcing Appendix C on the server. Write a test per role that tries a forbidden action and confirms it is refused.
- The audit log is written by the database (trigger), not the browser, so users can't edit it.
- Choose a nearby Asia region (e.g. Singapore) when creating the project.
- **Keep the local-storage demo mode** (§0.6). Switch between demo mode and the Supabase backend with a setting or environment variable.

**Known free-tier limits** (checked Dec 2, 2026 at supabase.com/pricing):

- 500 MB database, 1 GB file storage (50 MB max per file), 5 GB egress per month, 2 active projects
- Free projects **pause after 7 days of inactivity**. Resume from the dashboard before test sessions.
- Export data regularly. Don't rely on free-tier backups.

**Data rule:** test sessions use only fictional/anonymized data (Data Privacy Act of 2012), as the proposal states.

**OPEN:** Hanny to confirm with the adviser that moving from browser storage to a database is acceptable. This changes the proposal's Sections 1.5 and 3.11.

---

## 10. PWA (SHOULD)

- Add a web app manifest (name "PMS — Project Monitoring System", icons, theme color) and a service worker (generated with the build tool's PWA plugin where possible).
- **Offline:** cache the app shell plus the last synced data for the user's projects.
- **Queued updates while offline:** only progress updates, delivery updates and corrective-action updates. Rule: last update wins, and show "Saved — will sync when online".
- Approvals, baselines, reports and CPM-affecting structural edits require a connection.
- Test install on Android (Chrome), iPhone (Safari → Add to Home Screen) and desktop (Chrome/Edge).
- **Known limit:** iPhone PWA support is more limited (manual install, smaller storage, push only after adding to the home screen).

---

## 11. Testing plan

### 11.1 Unit tests: CPM engine (must pass before any UI work)

**Test network 1** (all FS, lag 0, working days, start = day 0):

| Activity | Duration | Predecessors |
|---|---|---|
| A Surface prep | 3 | — |
| B Epoxy injection | 2 | A (FS) |
| C Column jacketing | 6 | A (FS) |
| D Epoxy curing | 1 | B (FS) |
| E Finishing | 2 | C (FS), D (FS) |

Expected results:

| Activity | ES | EF | LS | LF | TF | FF | Critical |
|---|---|---|---|---|---|---|---|
| A | 0 | 3 | 0 | 3 | 0 | 0 | Yes |
| B | 3 | 5 | 6 | 8 | 3 | 0 | No |
| C | 3 | 9 | 3 | 9 | 0 | 0 | Yes |
| D | 5 | 6 | 8 | 9 | 3 | 3 | No |
| E | 9 | 11 | 9 | 11 | 0 | 0 | Yes |

Project finish = 11. Critical path = A → C → E.

**Additional tests to write:**

- FS with lag (e.g. pour → strip forms FS + 7)
- SS with lag (e.g. blockwork → plastering SS + 2)
- Cycle detection (A → B → A) returns an error and no results
- A link to a missing activity returns an error
- An FF/SF link returns the unsupported error
- Zero-duration milestone
- Calendar: a duration spanning a Sunday and a holiday converts to the correct calendar dates
- Progress recompute: an in-progress activity at 50% with a data date mid-project. Remaining duration and successor dates move correctly, and float erosion is computed.
- Negative float appears when progress pushes the finish beyond the baseline finish/target

### 11.2 Integration tests

- Epoxy scenario (demo case): Column Jacketing — Level 3 planned start Oct 15, 2026; epoxy required on site Oct 12; expected Oct 18 (from the proposal). After the demo case has full logic, check that the status and message follow §4.3 using the **engine's** float value.
- Delay-cost suggestion appears only when the finish moves, and only reaches the forecast after PM approval.
- Role tests (Supabase): each role is refused at least one forbidden action, enforced by the server.
- MSPDI round trip: import → export → re-import gives the same activities, links and durations.

### 11.3 Validation harness (thesis evidence)

Build a simple page or export that lists ES, EF, LS, LF and TF per activity, so Hanny can compare three independent results:

1. Her hand computation of a 10–12 activity subset of the demo case
2. The same network computed in MS Project (via MSPDI export) or ProjectLibre
3. PMS

Values should match exactly. Any difference must be explained (e.g. a calendar setting).

### 11.4 Device and print checks

- Android phone (preferably low-end), iPhone, Windows laptop; Chrome, Safari and Edge
- Offline: turn data off, submit a progress update, turn data on, and confirm it syncs
- Print: A3 Gantt PDF and the Critical Path & Float report

---

## 12. Optional: receipt scanning (COULD, not part of thesis evaluation)

- Cost module: "Scan receipt" uses the phone camera or an upload.
- OCR runs in the browser (Tesseract.js). Extract supplier, date, OR/invoice number and total using pattern rules.
- **The user always confirms or corrects** before it becomes an actual cost transaction linked to a cost code and PO.
- Limits: printed receipts only (handwritten receipts are not supported), accuracy drops on faded thermal paper, and line items are not extracted. Receipt images may contain personal data, so use test data only.
- Build only after all MUST items are done and tested.

---

## 13. Suggested build order

1. **Inspect** the existing code and data model, and report back to Karl.
2. **CPM engine** as a pure module + unit tests (§3, §11.1).
3. **Schedule checks** (§5) + tests.
4. **Data model additions** + recompute on progress (§3.2, §3.5).
5. **Schedule UI**: float columns, critical Gantt, filters, check badge (§6.1–6.3).
6. **Status rules + procurement integration + delay-cost suggestion** (§4).
7. **Demo case**: add full logic to the Norbert activities (logic from Hanny) and run the engine.
8. **Validation harness** (§11.3).
9. **MS Project XML** import/export (§7).
10. **Print/PDF** (§6.4).
11. **Supabase backend + role rules** (§9). Keep demo mode.
12. **PWA** (§10).
13. **Generator** (§8.1–8.3).
14. **Learn** (§8.4) and receipt scanning (§12), only if time allows.

After each step: run all tests, then summarize what changed and what Karl should check.

---

## 14. Open items (must be resolved by Karl/Hanny)

| # | Item | Who |
|---|---|---|
| 1 | Where the prototype code lives, and handing it to Claude Code | Karl |
| 2 | Adviser's resubmission deadline (the roadmap dates are out of date) | Hanny |
| 3 | Whether the adviser expects a working CPM feature at resubmission, or the revised write-up only | Hanny |
| 4 | Adviser OK on moving from browser storage to Supabase (affects proposal §1.5 and §3.11) | Hanny |
| 5 | Predecessor logic and durations for all 33 demo-case activities | Hanny |
| 6 | Work package list and productivity rates | Hanny |
| 7 | Final combined status-rule wording (§4.1) and remaining-duration rounding (§3.5) | Hanny |
| 8 | Daily time-related cost rate for the demo case | Hanny |

---

## 15. Thesis sections this build affects (for Hanny's write-up, not for code)

1.2 Statement of the Problem (Q3), 1.3 Objectives (obj. 3), 1.5 Scope (remove the CPM exclusion; clarify that MS Project file import/export is included and live sync is not), 1.6 Definitions (CPM terms), Chapter 2 (new CPM and float section), Fig. 1, Fig. 3 (add CPM engine), Fig. 4, Table 1, §3.4.4, Table 3, a new CPM computation section, §3.5 demo case + Table 6, Table 5 (new report), Appendix A (new items), Appendix B (new task: "Determine whether a late delivery will delay project completion"), §3.11 Limitations, Appendix D (demo steps), References (e.g. Kelley & Walker, 1959).
