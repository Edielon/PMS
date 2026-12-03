# MS Project Templates as Generator Pieces: Design

**Date:** 2026-12-03
**Branch:** `feat/msproject-templates`
**Builds on:** `docs/superpowers/specs/2026-12-02-cpm-engine-and-generator-design.md` (CPM engine, fragnet generator), `docs/briefs/PMS_CPM_Build_Brief.md` (§3, §5, §7) and `docs/briefs/PMS_Fragnet_Generator_Brief.md` (§G2–G4)

## 1. Intent

Hanny wants schedules generated from **her own MS Project templates** instead of the draft fragnet library. Her templates are **reusable pieces**: work packages such as "column jacketing per level" that get copied per level or area and linked, exactly the role the fragnets play today. She doesn't have the template files yet, so the importer is built from Microsoft's published XML format (MSPDI) and checked against her real files when they arrive.

"Covers every possibility" means that whatever she models in an MS Project template should either work in PMS or be reported clearly. Nothing is silently dropped. PMS still computes the critical path and float itself (the adviser's condition). The early/late dates and slack MS Project writes into the file are ignored for scheduling.

Approved by Karl: **Option B**. Import templates, and extend the engine to the link types and constraints templates can contain. Templates are kept **in the browser** for now, in the same store as the fragnet library, built so the store can move to a server later.

## 2. Goals

1. **Import** an MS Project XML file (MSPDI) in the browser: tasks, summary structure, links (all four types, with lag or lead), durations, milestones, constraints, custom fields, calendars. Store the original file text whole.
2. **Turn it into library pieces.** Each top-level summary task becomes one piece, with its activities and internal links. Links between pieces become suggested cross-links.
3. **Extend the CPM engine** to finish-to-finish (FF) and start-to-finish (SF) links, negative lags (leads), and date constraints: start/finish no earlier than, start/finish no later than, must start on, must finish on.
4. **Show an import report** before anything is saved: pieces, activities, links by type, and every warning and error, with the task name and what to do about it.
5. **Library integration.** Imported pieces appear in the library screen and the generator wizard next to the draft fragnets, can be set to repeat per level or area, and can be given a level chain.
6. **Re-read stored files** when the mapping rules change (once Hanny's real templates show what they contain), with no re-upload needed.
7. **Tests:**
   - a hand-written sample MSPDI file covering every link type, leads and lags, constraints, summary tasks, milestones, a custom field and a calendar
   - worked engine examples for every new link type and constraint

## 3. Non-goals

- Importing a whole project schedule from MS Project as a PMS project (main brief §7 "Import MS Project XML" stays tagged "Not working yet"), and XML export.
- Reading `.mpp` files (needs a server). Hanny saves as XML in MS Project.
- Quantity-driven durations from custom fields (approach C). The importer *keeps* custom fields, and a mapping setting can be added once her templates show the convention.
- Resources, costs, assignments, resource leveling, task calendars different from the project calendar.
- A server-side template library (Supabase). Browser storage now.

## 4. Anti-goals

- Using MS Project's computed dates or slack instead of PMS's own CPM.
- Silently dropping or changing anything in a template. Every skipped or approximated item appears in the report.
- Breaking the existing fragnet library, the generator fixtures (§G8.2, §G8.3) or any engine test. Existing networks with only FS/SS and lags of 0 or more must compute exactly as before.
- Guessing undocumented MSPDI codes and treating the guess as fact (see D4).

## 5. Constraints

- Browser only, no server. Parsing uses the browser's `DOMParser`; tests use a DOM implementation in Vitest (D9).
- The engine stays a pure function with integer working days. Template durations and lags are converted to working days (D3).
- Templates live in the browser's library store (`pms-fragnet-library-v1`), so "Reset demo data" doesn't remove them.
- Thesis scope: FF/SF links and constraints were out of scope in the main brief (§2). This branch brings them in. **Hanny should tell her adviser** (affects proposal §1.5 and the CPM section).

## 6. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| A. Import FS/SS only, report everything else as errors to fix in MS Project | Smallest. Hanny would have to rework templates that use FF/SF, leads or constraints | Rejected by Karl: doesn't cover every possibility |
| **B. Import everything, extend the engine to FF/SF, leads and constraints** | More work and a thesis scope change, but templates come in as she built them | **Chosen** |
| C. B plus durations scaled by quantities stored in custom fields | Depends on a custom-field convention Hanny doesn't use yet | Deferred: can be added on top of B |

Built to be easy to change later (Karl's request):
- the original file is stored
- reading the XML and turning it into pieces are separate steps
- everything unsupported is reported
- mapping rules can be re-run on stored files

## 7. Design

### 7.1 Modules

```
src/lib/msproject/
  mspdi.js      parseMspdi(xmlText) -> { project, calendars, tasks, links, customFields, issues }
                (step 1: XML -> plain data; no PMS rules; keeps every field it reads)
  toPieces.js   toPieces(parsed, options) -> { pieces[], crossLinks[], issues[] }
                (step 2: plain data -> library pieces in the fragnet format; the mapping rules)
  units.js      minutes / tenths-of-minutes / format codes -> working days
src/lib/fragnets/library.js   gains importTemplates(lib, file) / reReadTemplates(lib)
src/lib/cpm/cpm.js            FF/SF links, leads, constraints
src/lib/cpm/checks.js         updated rules (see 7.4)
src/pages/schedule/TemplateImport.jsx   import dialog + report, in the Fragnet library tab
tests/msproject/fixtures/sample-template.xml   hand-written MSPDI sample
```

### 7.2 Step 1: reading the file (`parseMspdi`)

Facts come from Microsoft's MSPDI reference (repo `MicrosoftDocs/office-developer-msproject-xml-docs`, Project 2007 schema; namespace `http://schemas.microsoft.com/project/2007`). Read elements by local name, so files with or without the namespace both work.

- **Project:**
  - `MinutesPerDay`, if missing default 480 (D3)
  - `MinutesPerWeek`
  - `StartDate`
  - `CalendarUID`
  - `ScheduleFromStart`, warning if 0
- **Tasks:**
  - `UID`, `ID`, `Name`, `WBS`, `OutlineNumber`, `OutlineLevel`
  - `Summary` (0/1), `Milestone` (0/1)
  - `Duration` as an ISO time span like `PT16H0M0S`, with `DurationFormat`
  - `ConstraintType` (0 = as soon as possible, 1 = as late as possible, 2 = must start on, 3 = must finish on, 4 = start no earlier than, 5 = start no later than, 6 = finish no earlier than, 7 = finish no later than) and `ConstraintDate`
  - `PercentComplete`, `ActualStart`, `ActualFinish`, `Notes`, `CalendarUID`
  - `Manual` and `Active` if present (newer files have them; the 2007 reference doesn't list them)
  - `ExtendedAttribute` (`FieldID`, `Value`)
- **PredecessorLink:**
  - `PredecessorUID`
  - `Type`: 0 = FF, 1 = FS, 2 = SF, 3 = SS
  - `LinkLag` in tenths of a minute
  - `LagFormat`
  - `CrossProject`
- **Calendars:** `Calendar` (`UID`, `Name`, `IsBaseCalendar`, `BaseCalendarUID`), `WeekDay` (`DayType` 1 = Sunday … 7 = Saturday, 0 = exception; `DayWorking`), and `Exceptions/Exception` (`TimePeriod/FromDate`, `ToDate`, `DayWorking`).
- **Custom field definitions:** the project-level `ExtendedAttributes/ExtendedAttribute` (`FieldID`, `FieldName`, `Alias`), so task values can be named (Text1 = FieldID 188743731 per the reference; others are resolved by name from the definitions, not hard-coded).

Output is plain data with every field kept. Malformed XML or a file with no tasks gives an error, never an exception.

### 7.3 Step 2: mapping to pieces (`toPieces`)

- **Pieces:** each top-level summary task (`OutlineLevel` 1 with `Summary` 1) is one piece, named after the summary task. Its non-summary descendants are the piece's activities. Nested summary names are kept as each activity's `group` (shown in the library and as the WBS group when generated). Top-level tasks that aren't under any summary go into one piece named after the file, with a warning.
- **Activity ID inside a piece:** the task's `UID`, prefixed `T` (e.g. `T12`), so re-imports keep the same codes.
- **Duration:** fixed duration in working days (see D3). Milestones (`Milestone` 1 or duration 0) become 0-day activities.
- **Links inside a piece:** kept with their type and lag in working days. Links between pieces become suggested cross-links (`from`/`to` as `PIECE:CODE`, no scope; Hanny sets the scope in the library). Links to tasks outside the file (`CrossProject` 1) are reported and skipped.
- **Links to or from a summary task:** expanded to the summary's start activities (for links into it) or end activities (for links out of it), with a warning naming the summary.
- **Constraints:** kept on the activity as `constraint: { type, offsetWd }`, a working-day offset from the template start (D11).
- **Actuals and percent complete** in a template: ignored, with one warning ("Templates should not carry progress").
- **Manual tasks:** imported, and warned that PMS schedules them automatically. **Inactive tasks** (`Active` 0) are skipped, with a warning.
- **Custom fields:** kept on each activity as `customFields: { Text1: "…", Number1: 12 }` for later use (approach C).
- **Calendar:** the template's calendar is not applied. The generated project uses its own PMS calendar. If the template calendar differs from Mon–Sat 8 h/day, warn: durations were converted using the template's minutes per day.
- **Piece defaults:**
  - repeats per "level or area"
  - no level chain
  - category "MS Project templates"
  - `source: { kind: 'msproject', file, importedAt, pieceKey }`
  - no rates, so no draft-rate badge; instead a "From MS Project: file name" tag

### 7.4 Engine extension (`computeCPM`)

Integer working days, same day-index convention (`ES` 0 and duration 3 means `EF` 3).

**Forward pass, candidate early start for activity *j* with predecessor *i* and lag *L* (may be negative):**

| Link | Rule | Candidate ES(j) |
|---|---|---|
| FS | start(j) ≥ finish(i) + L | EF(i) + L |
| SS | start(j) ≥ start(i) + L | ES(i) + L |
| FF | finish(j) ≥ finish(i) + L | EF(i) + L − dur(j) |
| SF | finish(j) ≥ start(i) + L | ES(i) + L − dur(j) |

ES(j) = max(0, data date, constraints, all candidates).

**Backward pass, candidate late finish for predecessor *i* from successor *j*:**

| Link | Candidate LF(i) |
|---|---|
| FS | LS(j) − L |
| SS | LS(j) − L + dur(i) |
| FF | LF(j) − L |
| SF | LF(j) − L + dur(i) |

LF(i) = min(anchor finish, constraints, all candidates). The existing progress rules carry over: started activities ignore start-based successor links (SS, SF); finished successors don't constrain.

**Free float:** the minimum over successors of the slack in each link's own rule, e.g. FF: EF(j) − L − EF(i).

**Constraints** (date converted to a day index *d* on the project calendar):

| Type | Forward | Backward |
|---|---|---|
| Start no earlier than (4) | ES ≥ d | — |
| Finish no earlier than (6) | ES ≥ d + 1 − dur | — |
| Start no later than (5) | — | LS ≤ d, so LF ≤ d + dur |
| Finish no later than (7) | — | LF ≤ d + 1 |
| Must start on (2) | ES ≥ d | LF ≤ d + dur |
| Must finish on (3) | ES ≥ d + 1 − dur | LF ≤ d + 1 |
| As late as possible (1) | — | reported: "not applied; PMS schedules as soon as possible" |

"No later than" and "must" constraints can make total float negative, as in MS Project. The existing `startNoEarlierThan` field (used by migration) maps to type 4.

**Checks (`checks.js`) change:**
- FF and SF are now supported. "Unsupported link" stays only for unknown type codes.
- Negative lags are allowed (leads). "Negative value" stays for negative durations. The large-lag warning uses the absolute value.
- New warning: a lead larger than the predecessor's duration.
- New warning: a constraint that conflicts with logic (forward ES pushed later than a "no later than" or "must" date).
- Cycle detection treats all four link types as dependencies.

### 7.5 Library and generator

- `importTemplates(lib, { fileName, text })` runs both steps.
  - New pieces are added.
  - Pieces from the same file and same summary name are replaced, which creates a new library version, like rate edits.
  - The original text is stored under `lib.templateFiles[fileName]`.
- `reReadTemplates(lib)` re-runs step 2 on every stored file. Pieces Hanny edited in PMS keep her edits (`userEdited`), matching the generator's rule.
- The generator (`generate`) needs no structural change. It copies activities and links per instance. The new link types and leads, constraints and custom fields are copied as they are.
- Library screen: an "Import MS Project template (XML)" button (Administrator and PM). It opens a dialog that shows the report and asks for confirmation. Imported pieces get a small editor for "repeats per" and "level chain" (the draft fragnets keep theirs from the JSON). There is also a "Re-read stored templates" button.
- Generator wizard: imported pieces appear under "MS Project templates". Pieces with no quantities skip the quantities step.

## 8. Decisions (calls I made; Karl or Hanny can change them)

| # | Decision | Why |
|---|---|---|
| D1 | One piece = one top-level summary task | The usual way to organise reusable packages in MS Project. Re-mappable later (step 2 is separate). |
| D2 | Template calendar not applied. Generated projects use their PMS calendar | Pieces are copied into projects with their own calendars. Applying per-template calendars would need task calendars (non-goal). |
| D3 | Durations and lags converted with the file's `MinutesPerDay` (default 480). A fraction of a day rounds up for durations, and to the nearest day for lags, with a warning listing each one | The engine works in whole working days. Hanny sees every rounding. |
| D4 | `LagFormat` codes aren't documented in the reference. Lags are converted from `LinkLag` (tenths of a minute, which is documented). If `LagFormat` matches the duration-format codes for elapsed (4, 6, 8, 10, 12) or percent (19, 20), a warning says the lag may be meant as elapsed time or a percentage and was treated as working time | Never present a guess as fact. Her real file will confirm. |
| D5 | Elapsed durations (`DurationFormat` 4, 6, 8, 10, 12, 20 and their estimated forms) are converted as working time, with a warning | Elapsed time needs a 24/7 calendar, which PMS doesn't model. |
| D6 | "As late as possible" is not applied and is reported | Rare in construction templates, and complicates the forward pass. |
| D7 | Custom fields are resolved by `FieldName` from the file's own definitions. Only Text1's ID (188743731) is documented; Number1's isn't | Avoids hard-coding undocumented IDs. |
| D8 | Imported pieces default to "repeats per level or area" with no level chain. Hanny sets these in the library | MS Project templates don't carry this. |
| D9 | `jsdom` added as a dev dependency so Vitest can run `DOMParser` in tests | The browser has `DOMParser`; Node doesn't. |
| D10 | The Schedule page's "Import MS Project XML" button (whole-project import, brief §7) stays "Not working yet" | Different feature, still deferred. |
| D11 | **Constraint dates are re-based.** On import, a constraint date is stored as a working-day offset from the template's `StartDate` (on the template's calendar). On generation it is turned back into a date from the generated project's start (on the project's calendar). The import report says so. *(Replaces "the date carries over unchanged" in §7.3.)* | A fixed date from a reusable template would land in the wrong year for every project. |
| D12 | **The Schedule activity editor is in scope.** It offers FS, SS, FF and SF, allows leads (negative lags), and gets a constraint field (type + date). Saving clears the old single `dep` field, which is kept only as the first link's type for older code. | Generated projects will contain these, and must stay editable. |
| D13 | **Imported cross-links default to scope "same level"**, and the library gets a scope selector for each cross-link (same level, next level up, ground level, all instances). The wizard lists them ticked, as it does now. | With no scope every instance links to every other, which is wrong for per-level pieces and can form loops. |
| D14 | **Re-reading keeps Hanny's edits.** Per piece (keyed by file + summary name): "repeats per", level chain, cross-link scopes and reviewed status are kept. Per activity (keyed by `T<UID>`): an edited duration is kept (`userEdited`). Activities that no longer exist are removed and listed in the report. A level chain or cross-link that points to a removed activity is dropped and listed. Projects already generated are not changed (they keep their copy). | Same rule as the generator: never overwrite user edits silently. |
| D15 | **In-progress activities with the new links use remaining duration.** FF/SF candidates use the remaining duration of a started successor in the forward pass and the remaining duration of a started predecessor in the backward pass. Start constraints (start no earlier than, start no later than, must start on) stop applying once an activity has started. Finish constraints still apply until it finishes. Finished activities ignore constraints. | Consistent with the existing progress rules (D12 of the engine design). |
| D16 | **Imported pieces and draft fragnets can be mixed.** The library's wildcard cross-links (mobilisation first, testing and close-out last) apply to imported pieces too when those fragnets are selected. The "Draft rates" badge and draft wording count only pieces that have rates and are unreviewed, so MS Project pieces never trigger it. | Hanny may combine her templates with general pieces until her own templates cover everything. |

## 9. Testing

- **Engine:**
  - for each of FF, SF, a negative lag, and each constraint type: a small network with the ES/EF/LS/LF/TF/FF worked out by hand in the test
  - a mixed network with all four link types
  - every existing engine and generator test passes unchanged (FS/SS behaviour identical)
- **Checks:** FF/SF no longer errors; leads allowed; lead-larger-than-duration and constraint-conflict warnings; cycle through FF/SF links.
- **Importer:** `tests/msproject/fixtures/sample-template.xml`, written by hand from the reference, with:
  - two top-level summary pieces, one nested summary
  - all four link types, a lead, a lag in hours
  - an elapsed-format lag, a link to a summary task, a link between pieces and a cross-project link
  - a milestone, each constraint type
  - a manual task and an inactive task
  - percent complete on one task
  - a Text1 custom field
  - a calendar with a holiday exception
- **Importer test asserts:** pieces, activity codes, durations in working days, links with types and lags, cross-links, and that every warning listed in §7.3 and D3–D7 appears.
- **Malformed input:** malformed XML, a non-MSPDI XML file and an empty task list each give a clear error.
- **Re-read:** changing a mapping rule and re-reading updates pieces and keeps user edits.
- **End to end:** import the sample, generate with two levels, run the CPM, and get no errors.
- **Manual:** in the browser, import the sample file, check the report, generate a project and see it computed.

## 10. Left to the builder

- Layout and wording of the import dialog and report, within `CLAUDE.md` conventions
- How the piece editor for "repeats per" and "level chain" looks
- Internal helper names beyond those in §7.1

## 11. Open items

| # | Item | Who |
|---|---|---|
| 1 | Send a real template saved as XML. Becomes a second test fixture, and confirms D1, D3–D5 and D7 | Hanny |
| 2 | Confirm with the adviser that FF/SF links and constraints are now in scope | Hanny |
| 3 | Decide whether templates should carry quantities and rates in custom fields (approach C) | Hanny, after item 1 |
