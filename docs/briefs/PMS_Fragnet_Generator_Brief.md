# PMS: Fragnet Schedule Generator, Extension Brief

**Extends:** `PMS_CPM_Build_Brief.md` (the main brief), mainly §8 "Schedule generator" and §8.4 "Learn"
**Data file sent with this brief:** `pms_fragnets_v0.1.json` (30 fragnets, 152 activities). The readable version is `PMS_Fragnet_Library_v0.1.md`.
**Brief date:** December 2, 2026
**Status:** Ready to build after the main brief's MUST items (CPM engine, checks, schedule UI). Items marked **OPEN** need Karl or Hanny.

---

## G0. Read this first (for Claude Code)

1. **We are using the fragnet approach** to create schedules. It is the "Generate" part of the main brief's **generate → check → compute → monitor → learn** loop. There are no thousands of fixed templates and no machine learning. A small library of reusable work packages (fragnets) gets copied per level or element and linked automatically. Durations are calculated from quantities.
2. **The generator only produces a schedule.** It does **not** compute dates itself. Every generated schedule goes through the main brief's §5 checks and §3 CPM engine, exactly like a schedule typed in by hand or imported from MS Project XML.
3. **The JSON is data, not code.** Load it into the fragnet library store (§G3). Never hard-code fragnets or rates in components.
4. **The rates are draft planning assumptions, not from an official standard.** Show them as drafts until Hanny reviews them (§G7). **Never add, invent or change rates yourself.** Rates change only through Hanny's edits or the Learn step with PM approval.
5. **Prerequisite:** build this after main brief §13 steps 2–5 (CPM engine, checks, data model, schedule UI) pass their tests.
6. Work in small steps with tests, as in the main brief. Report to Karl after each milestone in §G10.

---

## G1. How it works (user view)

```
Pick fragnets  →  Set levels & quantities  →  Preview  →  Generate draft  →  Checks + CPM  →  Edit freely  →  Approve baseline
 (from library)    (per instance, crews)       (counts,     (activities +     (main brief       (normal          (main brief)
                                               durations)   links created)    §5, §3)           schedule)
```

Example: "6-storey retrofit. Hacking L1–L6, epoxy injection L1–L6, column jacketing L1–L6, plus mobilization, testing and close-out." The user enters quantities per level, and PMS creates the full linked schedule in one step.

---

## G2. JSON format (exactly as in `pms_fragnets_v0.1.json`)

### G2.1 Top level

| Field | Type | Meaning |
|---|---|---|
| `name` | string | "PMS Fragnet Library" |
| `version` | string | "0.1-draft" |
| `date` | string | "2026-12-02" |
| `status` | string | Draft warning text. Show it in the library screen. |
| `units` | object | `crewDay` (8 working hours), `calendar` (Mon–Sat), `durationFormula` |
| `rangeCheckRule` | string | Warn if a rate is outside 0.6× to 1.5× of the default |
| `linkTypes` | string | "FS and SS only, lag in working days" |
| `fragnets` | array | The 30 fragnets (G2.2) |
| `suggestedCrossLinks` | array | Default links between fragnets (G2.4) |

### G2.2 Fragnet

| Field | Type | Meaning |
|---|---|---|
| `id` | string | e.g. `F11-CJK`. Unique. |
| `name` | string | e.g. "Column jacketing (RC jacket)" |
| `category` | string | General, Structure, Retrofit, Architectural, MEP |
| `repeatPer` | string | `project`, `level`, `footing group`, `area`, `flight`, `package`, `level or area` (G4.1) |
| `activities` | array | G2.3 |
| `sampleQuantities` | object | `{ quantityKey: number }`. Pre-fills the form and is used in tests. **Not real project data.** |
| `levelChain` | object or null | `{ type: "FS" \| "SS", from: code, to: code, lagWd }`. How a level's copy links to the next level's copy. |
| `notes` | string | Show it to the user in the library and preview |

### G2.3 Activity (two modes)

**Rate-based** (`mode: "rate"`):

| Field | Type | Meaning |
|---|---|---|
| `code` | string | Unique within the fragnet, e.g. `J1` |
| `name` | string | Activity name |
| `mode` | "rate" | |
| `quantityKey` | string | Which quantity drives it, e.g. `col_surface_m2`. Several activities can share one key. |
| `unit` | string | m2, m3, kg, t, pcs, lm, sets, points |
| `ratePerCrewDay` | number | Output of one crew in one 8-hour working day |
| `crew` | string | Crew composition text, for display |
| `defaultCrews` | integer ≥ 1 | Number of crews, editable per instance |
| `predecessors` | array | `{ activity: code, type: "FS" \| "SS", lagWd }` (inside the same fragnet) |

**Fixed** (`mode: "fixed"`):

| Field | Type | Meaning |
|---|---|---|
| `code`, `name`, `predecessors` | | as above |
| `mode` | "fixed" | |
| `durationWd` | integer ≥ 0 | Working days. 0 = milestone (e.g. `F20-CHB:W4`). |
| `basis` | string | Why that duration, e.g. "per manufacturer". Show it as a tooltip. |

### G2.4 Suggested cross-link

| Field | Type | Meaning |
|---|---|---|
| `from`, `to` | string | `"FRAGNET-ID:CODE"` (e.g. `"F13-EPX:EP5"`), or a wildcard rule (G4.4) |
| `type` | "FS" \| "SS" | |
| `lagWd` | integer ≥ 0 | |
| `scope` | string, optional | `same level`, `next level up`, `ground level`, `wet areas of the same level` (G4.3) |
| `note` | string, optional | Show it to the user |

### G2.5 Import validation (run on load, and refuse the file if any check fails)

- Fragnet `id`s are unique, and activity `code`s are unique within each fragnet
- Every predecessor `activity` exists in the same fragnet
- Link `type` ∈ {FS, SS}, and `lagWd` is an integer ≥ 0
- Rate activities: `ratePerCrewDay` > 0, `defaultCrews` is an integer ≥ 1, and `quantityKey` is present in `sampleQuantities`
- Fixed activities: `durationWd` is an integer ≥ 0
- No cycles inside any fragnet
- `levelChain.from` and `levelChain.to` exist in the fragnet
- Every non-wildcard cross-link `from`/`to` points to an existing `FRAGNET-ID:CODE`

The provided v0.1 file passes all of these. That was verified before sending.

---

## G3. Data model (add to the main brief's model)

**Library (shared, versioned):**

- `fragnet_library_versions`: `version`, `importedAt`, `status` (draft / reviewed)
- `fragnets`: the fields from G2.2, plus `libraryVersion`, `reviewed` (bool), `reviewedBy`, `reviewedAt`
- `fragnet_activities`: the fields from G2.3, plus `fragnetId`
- `fragnet_cross_links`: the fields from G2.4

**Per project:**

- `project_levels`: ordered list, e.g. `GF, L2, L3 …` or `L1 … L6`. Order = bottom to top. **OPEN:** whether the user can reverse the order for top-down work.
- `generation_instances`: `instanceKey`, `fragnetId`, `levelId` (nullable), `label` (e.g. "Footing group A"), `quantities {key: value}`, `crews {code: n}`, `wetArea` (bool, waterproofing only)

**On every generated schedule activity** (in addition to main brief §3.2):

- `sourceFragnetId`, `sourceCode`, `instanceKey`, `libraryVersion`
- `quantity`, `unit`, `crewsUsed`, `rateUsed` (a snapshot at generation time)
- `generated: true`, and `userEdited: true` once the user edits it

These source fields are what the Learn step (§G6) uses. Keep them even after the user edits the activity.

---

## G4. Generator algorithm

### G4.1 Instances (copies)

| `repeatPer` | Instances created |
|---|---|
| `project` | Exactly one, with no level (instance key `P`) |
| `level` | One per selected level. Instance key = the level code, e.g. `L3`. |
| `footing group`, `area`, `flight`, `package`, `level or area` | As many as the user adds, each with a label and an optional level tag |

### G4.2 Activities

For each instance, copy every activity of the fragnet:

- **ID:** `{fragnetId}:{code}@{instanceKey}`, e.g. `F11-CJK:J1@L3`. A non-level instance uses its own key, e.g. `@FGA`.
- **Display name:** `{activity name} — {level or label}`, e.g. "Surface preparation and chipping (roughening) — L3". Also group activities under the fragnet name in the WBS.
- **Duration:**
  - Rate: `ceil(quantity ÷ (ratePerCrewDay × crews))`, minimum 1 working day
  - Fixed: `durationWd`
  - **Quantity = 0 or left blank:** keep the activity as a **0-day milestone** so the internal logic stays connected, and mark it "not applicable" in the preview
- **Internal links:** copy the fragnet's predecessor links within the same instance

### G4.3 Level chains and scoped cross-links

- **Level chain** (fragnets with `levelChain`, level instances only): for consecutive levels n → n+1, add a link from `from@n` to `to@(n+1)` with the chain's type and lag.
- **Scope rules for cross-links:**
  - `same level`: link the instances that share a level (or level tag)
  - `next level up`: from level n's instance to level n+1's instance
  - `ground level`: only the lowest level's instance
  - `wet areas of the same level`: same level, but only for waterproofing instances with `wetArea = true`
- **If either side is missing** (fragnet not selected, or no instance on that level): skip the link and list it in the generation report. It is never an error.
- A cross-link with no `scope` that names two specific fragnets links every instance of one to every instance of the other. Only the project-level links use this today.

### G4.4 Wildcard cross-links (exact rules)

An instance's **start activities** are those with no internal predecessors. Its **end activities** are those that are no internal activity's predecessor.

1. `F01-MOB:M4` → `*first activity of every other fragnet*` (FS): link M4 to **every start activity of every instance except F01-MOB**.
2. `*last activity of every other fragnet*` → `F30-TNC:TC1` (FS): link **every end activity of every instance except F01-MOB, F30-TNC and F02-DEMOB** to TC1.
3. Apply a wildcard only if its named fragnet (F01-MOB or F30-TNC) is selected. Otherwise skip it and report it.

### G4.5 After generation

1. Run the main brief's §5 checks, then §3 CPM.
2. Show a **generation report**:
   - instances and activities created
   - links created (internal, chain, cross-link, wildcard)
   - links skipped and why
   - activities turned into 0-day milestones
   - check results
3. The result is a **draft schedule**. The user can edit anything, and the normal baseline approval applies.

### G4.6 Regenerating and editing

- Regenerating never overwrites activities marked `userEdited`. It shows a diff and asks first.
- After the baseline is approved, the generator can only **add** new instances, e.g. a variation order adding level 7. It never changes or deletes baselined activities.

---

## G5. User interface

1. **Library screen.** A list of fragnets by category, showing:
   - the draft/reviewed badge
   - activities, rates and crews
   - notes and fixed-duration bases
   - the cross-links that involve the fragnet

   Hanny can edit rates and mark a fragnet as reviewed. Restrict this to the Administrator and PM roles. **OPEN:** confirm which roles.
2. **Generator wizard** (Schedule module → "Generate schedule"):
   1. Define the project levels
   2. Pick fragnets, grouped by category
   3. Choose instances: tick levels for per-level fragnets, add labelled instances for the others
   4. Enter quantities per instance, pre-filled with sample values **marked as sample** so they're never used unknowingly. Crews can be edited.
   5. Preview: an activity count, the duration of each instance, and the cross-links to be created (the user can untick any)
   6. Generate
3. **Range warnings** in the wizard and the library. Flag any rate outside 0.6× to 1.5× of the library default, following `rangeCheckRule`.
4. Every generated activity shows its source fragnet and instance in its detail panel.

---

## G6. Learn (COULD, adds detail to main brief §8.4)

- When an activity is **finished** and has source fields: actual productivity = `quantity ÷ (actual working days × crewsUsed)`. Actual working days are counted on the project calendar from `actualStart` to `actualFinish`.
- Group samples by `sourceFragnetId + sourceCode`.
- Once there are at least **3 samples** (**OPEN**: Hanny to confirm), compare the average with the library rate. If the difference is over 10% (**OPEN**: confirm the threshold), suggest: "Actual {activity} productivity is X% lower/higher than the library rate. Update?"
- **The PM approves.** An approved change creates a **new library version**. Existing schedules keep their `rateUsed` snapshot and are never changed retroactively.
- Exclude samples with `userEdited` durations that were not based on quantity, and outliers outside the range rule. Show which samples were used.

---

## G7. Draft status and review

- Every fragnet in v0.1 starts as `reviewed: false`.
- While unreviewed: show a **"Draft rates – not yet reviewed"** badge in the library, the wizard and the generation report.
- Hanny reviews each fragnet using the checklist in `PMS_Fragnet_Library_v0.1.md`: rates, crews, fixed durations (curing, stripping lags, product cure times), activity breakdown and cross-links.
- **Fixed durations for curing and product cure times must follow the project specs or the manufacturer.** Show the `basis` text wherever the duration is displayed.

---

## G8. Tests

### G8.1 Import

- `pms_fragnets_v0.1.json` loads and passes every G2.5 check: 30 fragnets, 152 activities, 23 suggested cross-links.
- Broken copies are refused with a clear message: a duplicate code, an unknown predecessor, an FF link, a negative lag, a missing sample quantity, and a cycle.

### G8.2 Single-fragnet fixtures

Generate **one instance** of each fragnet with its `sampleQuantities` and `defaultCrews`, with no cross-links, then run the CPM engine. The total duration (project finish, working days) must equal:

| Fragnet | Finish | Fragnet | Finish | Fragnet | Finish |
|---|---|---|---|---|---|
| F01-MOB | 10 | F11-CJK | 35 | F21-PLAS | 16 |
| F02-DEMOB | 11 | F12-BJK | 33 | F22-TILE | 30 |
| F03-HACK | 18 | F13-EPX | 15 | F23-CEIL | 38 |
| F04-EARTH | 15 | F14-CFRP | 28 | F24-PAINT | 38 |
| F05-FTG | 19 | F15-SPALL | 16 | F25-DW | 5 |
| F06-COL | 25 | F16-SHW | 22 | F26-ROOF | 14 |
| F07-BMS | 38 | F17-BRACE | 15 | F27-WPRF | 24 |
| F08-SOG | 28 | F18-ANCH | 8 | F28-PLUMB | 11 |
| F09-STAIR | 22 | F19-FTGEN | 31 | F29-ELEC | 20 |
| F10-STEEL | 21 | F20-CHB | 14 | F30-TNC | 6 |

Spot checks (ES/EF in working-day index, start = 0):

- **F11-CJK:** J1 0–6 · J2 1–9 · J3 9–10 · J4 10–15 · J5 15–26 · J6 26–28 · J7 29–30 (TF 5) · J8 28–35. Critical: J1 → J2 → J3 → J4 → J5 → J6 → J8.
- **F20-CHB:** W1 0–1 · W2 1–14 · W3 4–12 (SS+3, TF 2) · W4 milestone 14–14. Critical: W1 → W2 → W4. This tests the SS link and the 0-day milestone.

### G8.3 End-to-end fixture: two-level retrofit

Generate with levels **L1, L2** and these fragnets, using sample quantities and default crews:

- F01-MOB (project), F03-HACK (L1, L2), F13-EPX (L1, L2), F11-CJK (L1, L2), F30-TNC (project), F02-DEMOB (project)
- All applicable suggested cross-links, level chains and wildcard rules (G4.3, G4.4)

Expected results:

- **47 activities, 69 links**, no check errors
- **Project finish = 84 working days**
- **Critical path:** M1 → M2 → M4 → H1@L1 → H2@L1 → H4@L1 → J1@L1 → J1@L2 → J2@L2 → J3@L2 → J4@L2 → J5@L2 → J6@L2 → J8@L2 → TC1 → TC2 → TC5 → D1 → D2 → D3 → D4

| Activity | ES | EF | LS | LF | TF |
|---|---|---|---|---|---|
| F13-EPX:EP5@L1 | 23 | 25 | 41 | 43 | 18 |
| F13-EPX:EP5@L2 | 23 | 25 | 41 | 43 | 18 |
| F11-CJK:J4@L1 | 38 | 43 | 43 | 48 | 5 |
| F11-CJK:J1@L2 | 33 | 39 | 33 | 39 | 0 |
| F11-CJK:J8@L2 | 61 | 68 | 61 | 68 | 0 |
| F30-TNC:TC1@P | 68 | 70 | 68 | 70 | 0 |
| F02-DEMOB:D4@P | 82 | 84 | 82 | 84 | 0 |

This fixture also shows the thesis point: epoxy injection has 18 days of float, so a short epoxy delay would **not** move the finish date.

### G8.4 Behavior tests

- Quantity 0 → the activity becomes a 0-day milestone, and the logic stays connected
- A cross-link whose other fragnet isn't selected → skipped and listed in the report, not an error
- Regenerating with a user-edited activity → it isn't overwritten, and a diff is shown
- After baseline approval → the generator can only add instances
- Range warning appears when a crew rate is entered outside 0.6× to 1.5×
- The draft badge shows while `reviewed = false`

---

## G9. Out of scope for the generator

- FF and SF links (the same as the main brief)
- Resource leveling or crew-availability optimization. Crews only affect duration.
- Automatic quantity take-off from drawings or BOQ files. Quantities are typed in. **OPEN / future:** BOQ import.
- Any rate source other than the library, Hanny's edits, or approved Learn suggestions

---

## G10. Build order (after main brief §13 steps 2–5)

1. JSON import + G2.5 validation + library tables (§G3) + G8.1 tests
2. Library screen with draft badge, notes, bases (§G5.1, §G7)
3. Generator core: instances, activities, internal links, durations (§G4.1–G4.2) + G8.2 tests
4. Level chains, scoped cross-links, wildcards, generation report (§G4.3–G4.5) + G8.3 fixture
5. Generator wizard UI (§G5.2–G5.4)
6. Regeneration and baseline protection (§G4.6) + G8.4 tests
7. Learn (§G6). COULD, only after everything above passes.

After each step: run all tests, then summarize for Karl what changed and what to check.

---

## G11. Open items

| # | Item | Who |
|---|---|---|
| 1 | Review all fragnet rates, crews, fixed durations and cross-links | Hanny |
| 2 | Which roles can edit the library and mark it reviewed | Hanny |
| 3 | Learn thresholds: minimum samples (suggest 3) and difference that triggers a suggestion (suggest 10%) | Hanny |
| 4 | Whether level order can be top-down for some retrofit work | Hanny |
| 5 | Real quantities for the Norbert demo case, replacing sample quantities | Hanny |
