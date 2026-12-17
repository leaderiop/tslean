---
id: T-BLT-EXIT
title: "Close BLT: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: BLT
lane: process
status: claimed
owner: wf105-impl-T-BLT-EXIT
claimed_at: "2026-12-17T13:35:55Z"
size: S
priority: normal
depends_on: [T-BLT-01, T-BLT-02, T-BLT-03, T-BLT-04, T-BLT-05, T-BLT-06, T-BLT-07, T-BLT-08, T-BLT-09, T-BLT-10, T-BLT-11, T-BLT-12, T-BLT-13, T-BLT-14, T-BLT-15, T-BLT-16, T-BLT-17, T-BLT-18, T-BLT-19, T-BLT-20, T-BLT-21, T-BLT-22, T-BLT-23, T-BLT-24, T-BLT-25, T-BLT-26, T-BLT-27, T-BLT-28, T-BLT-29, T-BLT-30, T-BLT-31, T-BLT-32, T-BLT-33, T-BLT-34, T-BLT-35, T-BLT-36, T-BLT-37, T-P6-18, T-P2-53, T-P0-27, T-P0-45, T-P5-09, T-P0-78, T-P6-17, T-P6-07, T-P6-03a, T-P6-32, T-P0-77]
human_gate: null
touches:
  - ".tasks/reports/BLT-exit.md"
  - ".plan/GLOSSARY.md"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03, D-09, D-10]
findings: []
fulfils: []
relates: []
---

# T-BLT-EXIT — Close BLT: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every BLT task is done. This task produces `.tasks/reports/BLT-exit.md`, which records five checks:
- D-03's Verification section, measured item by item;
- the deletion check, proving with `rg` that the 26 tables, 12 parsing idioms and 12 alias sites are down to the catalogue, `FACADE` and the adapter's row table;
- the replacement of the old tests by tests at the catalogue's interface;
- that T-P2-59 is done;
- that `libCallForm`'s only remaining caller is `packages/smt/src/encode.ts`, whose removal T-RUN-05 owns (or that T-RUN-05 has already removed it).

New domain terms are appended to `.plan/GLOSSARY.md`.

## Why
D-01 §6: each epic ends with an exit task that measures its decision's Verification section, runs the deletion test, verifies test replacement and records the domain terms. Without it, "BLT is done" is a claim, not evidence. T-TRK-EXIT depends on this report.

## Findings addressed
- None directly (EXIT tasks carry no findings, D-01 V1). The report proves C03.1–C03.12 are closed by the tasks that list them.

## Decision
- **D-01 §6:** "Each `T-<EPIC>-EXIT` measures the epic's exit gate (the 'Verification' section of its D-NN); runs the deletion test (the listed shallow modules, tables and walkers are gone, checked with `rg`); verifies test replacement; adds the epic's domain terms to `.plan/GLOSSARY.md`; writes `.tasks/reports/<EPIC>-exit.md`."
- **D-03 "Verification":** the numbers this report must show.
- **D-09 "D-03 handoff":** `value-sources.test.ts` stayed unchanged when the fact reader switched to rows.

## Read first
- `.tasks/decisions/D-03-builtin-rows.md` "Verification" and "Inventory".
- The handoff logs of T-BLT-01…09, T-BUG-05, T-BUG-06 and `.plan` T-P2-59.
- `.plan/GLOSSARY.md` (format: `| **Term** | Plain words | Precise meaning |`, alphabetical).
- An existing exit report for form: `.plan/reports/P0-exit.md` and `.plan/templates/PHASE-EXIT-REPORT.md`.

## Deliverables
- **`.tasks/reports/BLT-exit.md`**, with these sections:
  - **(1) Verification (D-03).**
    - Tables before and after: 26 → the catalogue + `FACADE` + `EFFECT_ROWS`.
    - Id-parsing idioms: 12 → 1 (`builtinRef`), enforced by step 83.
    - Owner-alias sites: 12 → 1 (`ref.ts`).
    - Pure refactors byte-identical: TSIR goldens after BLT-02 and BLT-03 (except the listed constructor refusals), the Lean corpus after BLT-07, only-`form` golden diffs after BLT-06.
    - D-03's probe re-run: `Object.hasOwn(p,"x")` / `Reflect.has(p,"x")` → TSL-E305 / TSL-E310; `new Map(m)` / `new Set(s)` → translated and agreeing with Node; `new Set("ab")` → TSL-E205; `x:es/String#prototype.slice` and the `thisArg` map → listed in `module.externals` (T-BUG-06).
    - Compile-time completeness: removing a `FACADE` entry fails `tsc`, and adding a lib member fails `builtins-lib.test.ts` (both demonstrated).
    - The cost of adding a built-in: T-BLT-09's dry-run `git diff --stat`, against T-P2-30's ff09f81b + 20d72576.
  - **(2) Deletion check.** Each command below, with its (empty) output.
  - **(3) Test replacement.**
    - New interface tests: `packages/tsir/test/builtins-{ref,catalogue,forms}.test.ts`, `form-migration.test.ts`, `packages/front/test/builtins-lib.test.ts`, `library-callback-facts.test.ts`, `collection-constructors.test.ts`, `packages/translate/test/facade.test.ts`, `collection-constructors.test.ts`, `tests/check-builtin-ids.test.ts`.
    - Deleted: `mutating-members.test.ts`, `libcall-rows.test.ts`, `builtins-parity.test.ts`, and the lib sections of `ownership-params.test.ts`.
    - Guards unchanged: T-BUG-05's `reflective-reads.test.ts`, `value-sources.test.ts`, and the e2e suites.
  - **(4) Census.** TSL-C1 before BLT (the last census before T-BLT-01) and after T-BLT-08, with every delta attributed to a task.
  - **(5) Open items.**
    - `libCallForm`: owned by T-RUN-05; record T-RUN-05's status and `rg -n 'libCallForm' packages`.
    - Any `.plan` rows ported (T-P2-26, T-P2-53, T-P0-45).
- **`.plan/GLOSSARY.md`**: appended rows, alphabetical, one per new term:
  - **Built-in catalogue**: plain words "the one dictionary of what JavaScript's built-ins do"; precise: `@ts-lean/tsir/builtins`, one row per canonical member with facts and forms.
  - **Call form (`FormId`)**: "which modelled shape a library call has"; precise: recorded in TSIR `libCall.form` since `tsir/0.3`.
  - **Canonical owner**: "Array, whether the type says `ReadonlyArray` or not"; precise: `ref.ts` canonicalisation, a lookup concern that never rewrites TSIR ids.
  - **Facade row (`FACADE`)**: "how the translator spells a form in Lean"; precise: complete by type over `FormId`.

## Instructions
1. **Claim.** Confirm every dependency is done and `.plan` T-P2-59 is `done` (paired merge with T-BLT-08).
2. **Run the deletion check** from a clean checkout of `main`, recording each output. Every one must print nothing or exit 0:
   - `rg -n "mutating-members|MUTATING_MEMBERS|FRESH_RESULTS|SLOT_DUPLICATING|LIVE_VIEW_OWNERS|LIVE_VIEW_MEMBERS|NON_RETAINING_OWNERS|NON_RETAINING_OBJECT_STATICS|THROWING_READS|NEEDS_INITIAL|ELEMENT_TO_STRING|ELEMENT_CALLBACKS|FOLD_CALLBACKS|MEMBERSHIP|OWN_KEY_READERS|REFLECTED_OPERATIONS|reflectedOperationRefusal|parseBuiltinMember|externalRetainsArgs|returnsFreshContainer" packages`
   - `rg -n "unmodelledCallShape|callbackShapeRejection|typedShapeRejection|LIB_CALL_TABLE|SET_HAS_MODELS|INDEX_CALLBACK_ROWS|LIB_CALL_MODELS|LIB_CALL_FACADE_NAMES|DEFAULT_SORT_ROWS|LIB_CONST_VALUES|LIB_CONSTS|libRow\b|DATA_FIRST|rowLabel" packages`
   - `test ! -e packages/front/src/registry/es.ts && test ! -e packages/front/src/mutating-members.ts && test ! -e packages/translate/test/libcall-rows.test.ts && test ! -e packages/front/test/builtins-parity.test.ts`
   - `node scripts/check-builtin-ids.mjs`
   - `rg -n "ELEMENT_CONTAINERS" packages`: expected no match once T-FLOW-11 has landed. If FLOW-11 is not done yet, record it as FLOW's open item; the only table outside BLT's own tasks is FLOW's to delete.
3. **Measure D-03 "Verification"** item by item, re-running the probes through `ts-lean extract --out` on a scratch project, and the compile-time completeness demonstrations (a temporary edit, reverted). Paste the evidence.
4. **Census.** Take TSL-C1 from the committed `.reports/tsl/census/qadi.json` history (`git log -p -- .reports/tsl/census/qadi.json`) and attribute each delta.
5. **Write** `.tasks/reports/BLT-exit.md` and the glossary rows.
6. `node scripts/check-plan.mjs` exits 0 (T-TRK-01 has landed by now; T-BLT-09 depends on it).

## Tests replaced (deleted / moved)
- **New at the interface:** none (an exit task measures).
- **Deleted:** none.
- **Kept unchanged:** everything; this task changes only the report and the glossary.

## Acceptance criteria
- [ ] `.tasks/reports/BLT-exit.md` exists with sections (1)–(5), each measurement carrying its command and output.
- [ ] Every deletion-check command of step 2 prints nothing or exits 0, pasted into the report. `ELEMENT_CONTAINERS` is either gone or recorded as FLOW's open item.
- [ ] D-03's probe re-run matches the expected outcomes in (1).
- [ ] `.plan` T-P2-59 has `status: done`, with a handoff entry citing T-BLT-08.
- [ ] `rg -n 'libCallForm' packages` → only `packages/smt/src/encode.ts` and `packages/tsir/src/builtins/forms.ts` (T-RUN-05 not yet done), or no match (T-RUN-05 done); the report names T-RUN-05 as the owner.
- [ ] `.plan/GLOSSARY.md` gains the four terms, alphabetically placed.
- [ ] `pnpm check` exits 0.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- **Measure on `main`, not on a branch.** The report is evidence for T-TRK-EXIT and for the `.plan` phase exits that wait on epic exits (D-01 §3).
- **The census needs a qadi checkout** (`QADI_SRC`). Use committed history rather than re-running if none is available, and say so.
- **Don't fix anything here.** A failing check reopens the owning task under PROTOCOL §10; this task never patches code.

## Out of scope
- Any code change (a failure reopens its owning task).
- FLOW's, SRC's and CHK's own exit measurements.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · touches amended
- §6.3: added `packages/tsir/test/fixtures/mutation-catalogue/**`. T-P2-63's catalogue golden pins every built-in row; a catalogue change regenerates it with `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` (byte-stable).
