# MS Project Templates as Generator Pieces — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import MS Project XML (MSPDI) templates as reusable library pieces, and extend the CPM engine to FF/SF links, leads and date constraints.

**Architecture:** Two pure steps: `parseMspdi` (XML → plain data) and `toPieces` (plain data → fragnet-format pieces), so mapping rules can be re-run on stored files. The library stores the original text and the pieces; the generator copies them like fragnets. The engine gains the four link rules and a constraint table, keeping FS/SS results identical.

**Tech Stack:** React 18, Vite 5, Vitest 2, jsdom (new dev dependency, tests only), browser `DOMParser`.

**Spec:** `docs/superpowers/specs/2026-12-03-msproject-templates-design.md`

## Global Constraints

- Engine stays a pure function in integer working days; day 0 = project start; ES 0 + duration 3 → EF 3.
- Existing networks with only FS/SS and lags ≥ 0 compute exactly as before: every existing test passes unchanged.
- MSPDI link `Type`: 0 = FF, 1 = FS, 2 = SF, 3 = SS. `LinkLag` in tenths of a minute. `MinutesPerDay` default 480.
- `ConstraintType`: 0 ASAP, 1 ALAP, 2 MSO, 3 MFO, 4 SNET, 5 SNLT, 6 FNET, 7 FNLT.
- Elapsed `DurationFormat`/`LagFormat` codes: 4, 6, 8, 10, 12, 20 (+ estimated 36, 38, 40, 42, 44, 52); percent: 19, 20.
- Durations round up to whole days; lags round to nearest; each rounding is warned.
- Templates live in `pms-fragnet-library-v1` under `lib.templateFiles[fileName]`.
- Nothing dropped silently: every skipped or approximated item appears in `issues` with the task name and what to do.
- UI: lucide icons only, `StatusBadge`/labels, validation messages say how to fix; Admin and PM only for import.

## Review Focus

1. A template with a link from a piece's activity to a task in the same piece through a summary task → expanded to start/end activities, never a crash on a missing code.
2. FF/SF links where the successor is a milestone (duration 0) → ES never negative (clamped at 0 / data date).
3. Re-reading after Hanny edited a duration → edit kept; activity removed from the file → listed and level chain dropped.
4. Constraint offset beyond the project's calendar (holiday shifts) → date computed on the project's calendar via `dateAt`, no exception.
5. File with BOM / no namespace / Windows line endings → parses.

---

### Task 1: Engine — FF/SF links, leads, constraints

**Files:** Modify `src/lib/cpm/cpm.js`, `src/lib/cpm/checks.js`. Test: `tests/cpm/links-constraints.test.js`.

**Produces:** activity fields `predecessors[].type ∈ FS|SS|FF|SF`, `lagWd` any integer, `constraint: { type: 'SNET'|'SNLT'|'FNET'|'FNLT'|'MSO'|'MFO'|'ALAP', date: 'YYYY-MM-DD' } | null`. `startNoEarlierThan` keeps working (= SNET). Exports `CONSTRAINT_TYPES` (code → label) from `cpm.js`.

- [ ] Tests (hand-worked, Mon–Sat calendar, start 2026-03-02): FF A(5)→B(3) lag 0 → B.ES 2, B.EF 5; SF A(4)→B(2) lag 0 → B.ES 0 (clamped), EF 2; FS lead −2 A(5)→B(3) → B.ES 3; backward FF: LF(A) = LF(B) − L; FF float; each constraint (SNET, FNET, SNLT, FNLT, MSO, MFO) shifts ES/LF as the design table says, SNLT/FNLT produce negative TF when logic pushes past; ALAP gives warning `alap-not-applied`; mixed network of all four types; constraint conflict warning `constraint-conflict`; lead > predecessor duration warning `large-lead`; FF/SF no longer error; cycle through FF link reported; started activity ignores start constraints.
- [ ] Run, see failures. Implement. Run full suite — all existing tests pass.
- [ ] Commit `feat(cpm): FF/SF links, leads and date constraints`.

### Task 2: MSPDI reader and units

**Files:** Create `src/lib/msproject/units.js`, `src/lib/msproject/mspdi.js`, `tests/msproject/fixtures/sample-template.xml`, `tests/msproject/mspdi.test.js`. Add `jsdom` dev dependency; tests use `// @vitest-environment jsdom`.

**Produces:**
- `parseDuration(iso) → minutes`, `durationToWd(minutes, mpd) → { wd, rounded }` (ceil), `lagToWd(tenths, mpd) → { wd, rounded }` (nearest), `isElapsedFormat(code)`, `isPercentFormat(code)`.
- `parseMspdi(text) → { ok, project: { name, title, startDate, minutesPerDay, minutesPerWeek, calendarUID, scheduleFromStart }, calendars: [{ uid, name, isBase, baseUid, weekDays: [{ dayType, working }], exceptions: [{ from, to, working }] }], tasks: [{ uid, id, name, wbs, outlineNumber, outlineLevel, summary, milestone, durationMin, durationFormat, constraintType, constraintDate, percentComplete, actualStart, actualFinish, notes, manual, active, ext: { [fieldId]: value }, links: [{ predUid, type: 'FF'|'FS'|'SF'|'SS', typeCode, lagTenths, lagFormat, crossProject }] }], customFields: [{ fieldId, fieldName, alias }], issues: [{ severity, code, message }] }`. Errors (`ok:false`): malformed XML, not a `Project` root, no tasks.
- [ ] Write fixture per spec §9 (two top-level summaries, one nested summary, all four link types, lead, hour lag, elapsed lag, link to a summary, cross-piece link, cross-project link, milestone, each constraint, manual task, inactive task, percent complete, Text1 field, calendar with holiday). Tests assert parsed counts, types, lags, constraint codes, ext values and the three error cases.
- [ ] Implement with `DOMParser`, matching elements by `localName`. Strip BOM.
- [ ] Commit `feat(msproject): read MS Project XML (MSPDI)`.

### Task 3: Pieces from parsed templates

**Files:** Create `src/lib/msproject/toPieces.js`, `tests/msproject/toPieces.test.js`.

**Produces:** `toPieces(parsed, { fileName }) → { pieces, crossLinks, issues }`. Piece = fragnet shape: `{ id: 'MSP-<slug(file)>-<summaryUid>', name, category: 'MS Project templates', repeatPer: 'level or area', levelChain: null, sampleQuantities: {}, notes, activities: [{ code: 'T<uid>', name, mode: 'fixed', durationWd, group, predecessors: [{ activity, type, lagWd }], constraint: { type, offsetWd } | null, customFields, manual }], source: { kind: 'msproject', file, pieceKey: summaryName } }`. Cross-links `{ from: 'PIECE:CODE', to, type, lagWd, scope: 'same level', source: 'msproject' }`. Issue codes: `rounded-duration`, `rounded-lag`, `elapsed`, `lag-format`, `summary-link`, `cross-project`, `progress`, `manual`, `inactive`, `alap`, `loose-tasks`, `calendar`, `schedule-from-finish`.
- [ ] Tests on the fixture: piece count/names, codes, durations, internal links with types/lags, summary-link expansion, cross-link, constraint offsets (D11), customFields `{ Text1: … }` resolved by FieldName, every issue code above present.
- [ ] Implement. Commit `feat(msproject): turn templates into library pieces`.

### Task 4: Library, generator and project integration

**Files:** Modify `src/lib/fragnets/library.js`, `generator.js`, `links.js`, `project.js`. Test `tests/msproject/library.test.js`.

**Produces:** `importTemplates(lib, { fileName, text }, at) → { ok, lib, report: { pieces, activities, links: {FS,SS,FF,SF}, crossLinks, issues, replaced } }` (stores `lib.templateFiles[fileName] = { text, importedAt }`; replaces pieces with same `source.file + pieceKey`, keeping D14 edits; new version). `reReadTemplates(lib, at) → { lib, report }`. `setPieceOptions(lib, fid, { repeatPer, levelChain })`, `setCrossLinkScope(lib, linkId, scope)`. `validateLibrary` accepts FF/SF and negative lags. Generator copies `constraint` and `customFields`; `chainLinks` works for any `repeatPer` including `level`; `report.draft` counts only pieces with rate activities that are unreviewed. `createGeneratedProject` turns `constraint.offsetWd` into `constraint.date = dateAt(cal, start, offsetWd)`. Cross-link scope `'all instances'` = no restriction.
- [ ] Tests: import fixture → pieces in lib, version bumped, file stored; re-import after `editRate` keeps edited duration (`userEdited`); removed task listed; end-to-end: import, generate two levels, `createGeneratedProject`, `projectCPM` ok with no errors; draft flag false for template-only selection.
- [ ] Implement. Full suite green. Commit `feat(library): import and re-read MS Project templates`.

### Task 5: UI

**Files:** Create `src/pages/schedule/TemplateImport.jsx`. Modify `FragnetLibrary.jsx`, `GeneratorWizard.jsx`, `PredecessorEditor.jsx`, `Schedule.jsx`.

- Library: "Import MS Project template (XML)" (admin/pm) → file picker → report dialog (counts, issues grouped by severity) → confirm saves. "Re-read stored templates". For `source.kind === 'msproject'`: "From MS Project: file" chip instead of DraftBadge, editor for repeats per + level chain, scope select per cross-link, constraint and group columns.
- Wizard: pieces with no rate activities skip the quantities inputs; draft wording uses `report.draft`.
- Activity editor: link types FS/SS/FF/SF, lag may be negative (lead), constraint type + date field; `predecessorError` accepts all four types and negative integers.
- [ ] `npm run build` succeeds; browser check: import fixture, see report, generate, schedule computes; console clean.
- [ ] Commit `feat(ui): MS Project template import, piece options and link types`.
