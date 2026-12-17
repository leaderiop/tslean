---
id: T-BLT-EXIT
title: "Close BLT: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: BLT
lane: process
status: done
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
- [x] `.tasks/reports/BLT-exit.md` exists with sections (1)–(5), each measurement carrying its command and output.
- [x] Every deletion-check command of step 2 prints nothing or exits 0, pasted into the report. `ELEMENT_CONTAINERS` is either gone or recorded as FLOW's open item.
- [x] D-03's probe re-run matches the expected outcomes in (1).
- [x] `.plan` T-P2-59 has `status: done`, with a handoff entry citing T-BLT-08.
- [x] `rg -n 'libCallForm' packages` → only `packages/smt/src/encode.ts` and `packages/tsir/src/builtins/forms.ts` (T-RUN-05 not yet done), or no match (T-RUN-05 done); the report names T-RUN-05 as the owner.
- [x] `.plan/GLOSSARY.md` gains the four terms, alphabetically placed.
- [x] `pnpm check` exits 0.
- [x] `node scripts/check-plan.mjs` exits 0.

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

### 2026-12-17T14:55Z · wf105-impl-T-BLT-EXIT · claimed → in-progress → review
- Did: claimed on `main` (`46ca4db8c`, every `depends_on` `done`, T-P2-59, T-RUN-05 and T-FLOW-11 `done`). Wrote `.tasks/reports/BLT-exit.md` (sections 0-6) and appended four rows to `.plan/GLOSSARY.md`. No code changed. Branch commit `1f81e698c`.
- Acceptance:
  - [x] Report sections (1)-(5), each measurement with its command and output: `.tasks/reports/BLT-exit.md`.
  - [x] Deletion check (report §2):
    - cmd 1 and cmd 2 print 38 and 2 lines, all under `packages/tsir/src/builtins/**` (the catalogue's private constants, history comments, and `forms.ts`'s private `callbackShapeRejection`). The same patterns with `-g '!packages/tsir/src/builtins/**'` print nothing (exit 1).
    - The `test ! -e …` chain exits 0. `node scripts/check-builtin-ids.mjs` exits 0. `rg -n ELEMENT_CONTAINERS packages` prints nothing (T-FLOW-11 done, no FLOW open item).
    - Deviation: read literally, "prints nothing" fails for cmd 1 and 2. I read it by the Goal ("down to the catalogue, `FACADE` and the adapter's row table"), and the report records the literal output.
  - [x] D-03 probe through `ts-lean extract --out` on `.tmp/bltprobe`:
    - `Object.hasOwn` gives TSL-E305 and `Reflect.has` gives TSL-E310.
    - `new Map(m)` and `new Set(s)` get `Map.new:copy` and `Set.new:copy`. `ts-lean translate` emits `JsMap.copy`/`JsSet.copy` (exit 0). `npx vitest run packages/{translate,front}/test/collection-constructors.test.ts`: exit 0, 32 passed (Node agreement).
    - `new Set("ab")` gives TSL-E205.
    - `x:es/String#prototype.slice` and `x:es/ReadonlyArray#prototype.map` (thisArg) are in `module.externals`.
  - [x] T-P2-59 `status: done`, with handoff entry `2026-10-06T01:10Z · impl-T-BLT-08` ("Fulfilled by T-BLT-08"), merged in `26ea01ab9`.
  - [x] `rg -nw libCallForm packages`: no match (exit 1). T-RUN-05 `done` deleted it (`30db4d7f5`). The plain `rg -n` matches only the test helper `libCallForms` in `collection-constructor-refusals.test.ts`. The report names T-RUN-05 as owner.
  - [x] GLOSSARY: Built-in catalogue, Call form (`FormId`), Canonical owner and Facade row (`FACADE`), placed alphabetically.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5. This is an epic exit, so the reviewer runs the full gate solo (§9 step 5).
  - [x] `node scripts/check-plan.mjs`: exit 0, 745 tasks valid (23 warnings, all V11 globs on other `todo` tasks).
- Compile-time completeness (temporary edits, reverted; `git status --short` empty afterwards):
  - Deleting the `FACADE` row `"Array.some:idx"` makes `pnpm -s typecheck:packages` exit 1 with TS2741 at `facade.ts(112,14)`.
  - Injecting the lib member `Array#bltExitProbe` into `support/lib-members.ts` `readLib()` makes `npx vitest run packages/front/test/builtins-lib.test.ts` exit 1, 3 failed / 33 passed (baseline: 36 passed). I injected at the reader, not into the pinned lib `.d.ts`, because that file is in the shared pnpm store.
- Byte-identity:
  - `git log --grep='^T-BLT-NN:'` shows that only T-BLT-06 `c05576f09` touched `fixtures/golden/tsir`, with 66 `+"form"` lines plus the schema-version line. No BLT commit touched the Lean corpus.
  - Today: `gen-tsir-goldens --check` exit 0 (53 byte-identical); `gen-corpus-lean --check` exit 0 (156 byte-identical).
- Census: from committed history, with no qadi checkout. Before BLT, `34143427c`: 34/564 (6.03 %). After T-BLT-08, `86c256b28` = the census at the `26ea01ab9` merge: 31/560 (5.54 %). The whole delta is the qadi pin move `dd4d247` → `c75220e` (source drift), as T-BLT-05's handoff shows.
- Cheap gates (branch, after the commit):
  - `pnpm -s typecheck:packages`: exit 0
  - `node scripts/check-front-hygiene.mjs`: exit 0
  - `node scripts/check-plan.mjs`: exit 0
  - `node scripts/check-plan.mjs --touches-diff T-BLT-EXIT`: exit 0 (2 paths, inside touches)
- Pre-review gate: the diff touches no `packages/<pkg>/` and no check-step input except `.plan/GLOSSARY.md`, which check-plan reads (green above). No package vitest suite applies. No generator output can change, and `packages/tsir/test/fixtures/mutation-catalogue/**` is not changed: the catalogue is unchanged.
- Implementer mutations: none apply, because no guard, branch, refusal or fallback was added (report and glossary only).
- Open: report §5.3. `packages/front/src/lower/receiver-mutation.ts:557,657` compare a canonical `BuiltinRef.owner` with `"ReadonlyMap"`. They were added after BLT by `.plan` T-P2-31 (`419d93e2d`), are unreachable and have no behaviour effect. They are recorded for T-TRK-EXIT's re-review, not filed: filing in BLT would add a dependency to this exit. Mutation attestation: none needed. Any mutation-score evidence is deferred under D-21.
- Load: 1-minute load 6 to 18 during the measurements.

### 2026-12-17T16:55Z · wf105-rev-T-BLT-EXIT · review → done (approved, solo: epic exit, §9 step 5)
- Verdict: **approved**. train: solo (every epic exit task is a §9 step 5 solo exception). baseline-only: yes.
- §9 step 1: the diff is the report, four glossary rows and the task file. Tracker diff vs main is empty. `check-plan --touches-diff T-BLT-EXIT` exit 0 (3 paths, all inside). No code changed (Out of scope respected).
- §9 step 2 (re-run from this worktree, not from the implementer's log):
  - Deletion check: cmd 1 prints 38 lines (30 in `tsir/src/builtins/catalogue.ts`, 8 in `es/{array,collections,iterators,members,number(2),object,string}.ts`), cmd 2 prints 2 (`forms.ts:227,265`). With `-g '!packages/tsir/src/builtins/**'` both exit 1 and print nothing. `test ! -e` chain exit 0. `node scripts/check-builtin-ids.mjs` exit 0. `rg -n ELEMENT_CONTAINERS packages` exit 1. `rg -nw libCallForm packages` exit 1 (the plain form matches only the test helper `libCallForms`).
  - Every `depends_on`, T-P2-59, T-RUN-05 and T-FLOW-11: `status: done` (read from each file on `main`). T-P2-59's handoff cites T-BLT-08.
  - D-03 probe, my own scratch project `.tmp/revprobe` (the implementer's tsconfig, my own source, without the `keysOf` case): `ts-lean extract` exit 1 with TSL-E305 (`hasOwn`), TSL-E310 (`Reflect.has`), TSL-E205 (`new Set("ab")`). Forms `Map.new:copy`, `Set.new:copy`. `module.externals` = `x:es/String#prototype.slice`, `x:es/ReadonlyArray#prototype.map`. `ts-lean translate` exit 0, 6 translated. `npx vitest run packages/{translate,front}/test/collection-constructors.test.ts`: 32 passed.
  - Census: `git show 34143427c|86c256b28:.reports/tsl/census/qadi.json` totals 34/564 (0.0603) and 31/560 (0.0554). The only census commit in `34143427c..26ea01ab9` is `86c256b28`. `34143427c` precedes T-BLT-01 `5aec1b716`, and no census commit lies between them.
  - Glossary: the four rows sit in alphabetical position (Branded handle < Built-in catalogue < Call form < Canonical owner < Canonical sentinel; Facade (`TsLean.Spec`) < Facade row).
- §9 step 3 (independent probes, different edits from the implementer's; each reverted, `git status` clean):
  - Deleting the `FACADE` row `"Map.new:copy"` makes `pnpm -s typecheck:packages` fail with TS2741 at `facade.ts(112,14)`.
  - Adding the lib member `Set#revProbe` in `support/lib-members.ts` `readLib()` makes `builtins-lib.test.ts` fail (3 failed / 33 passed).
  - Reachability of report §5.3 checked: `builtinCallOf` (catalogue.ts:507) gets `ref` from `builtinRef`, whose `canonicalOwner` maps `ReadonlyMap` to `Map`. So `receiver-mutation.ts:557` `!== "ReadonlyMap"` and `:657` `"ReadonlyMap#get"` are dead operands, as the report says.
- Deviations judged:
  1. Accepted. "Prints nothing" read against the Goal: every match is inside the catalogue, either private seed constants the rows are built from or history comments. D-03's "26 tables → 1 catalogue" allows the catalogue's own internals, and the restricted form proves nothing is left outside it. The literal output is in the report.
  2. Accepted. Simulating at the reader exercises the same test path, and editing the shared pnpm store would be wrong.
  3. Accepted, with a note. The residue was added after BLT by `.plan` T-P2-31. It is dead code with no soundness effect, and T-TRK-EXIT reads every `<EPIC>-exit.md` and re-runs the architecture walk, so report §5.3 reaches it. It is not a reason to hold the BLT exit. The orchestrator may still file it as a follow-up cleanup.
  4. Accepted. The task's Pitfalls allow committed history.
  5. and 6. No effect.
- §9 step 4 cheap gates (rebased tree): `pnpm -s typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (745 valid, warnings only: V11 globs and the stale trackers expected on a branch).
- §9 step 5: rebased onto `main` `75fce6ed0` (only plan commits since the claim; no change under packages/scripts/lean/fixtures). R4: the task lists no D-11 regenerated artifact, and the catalogue golden is unchanged. Full gate:
  - `pnpm check` (detached, `.tmp/full-check.log`) exit 1. Every step up to 67 was ok. It aborted at `68-test-time-budget`: one test over budget, `lower-panic.test.ts > panic: typeAt`, 33118 ms > 27488 ms at load1 23.59. The step's own re-run alone was 28693 ms > 27820 ms at load1 24.29. Three other tests went over but were within budget alone.
  - §11.10 re-run alone: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` exit 0, 13782 tests judged, 0 over budget, `typeAt` at 1.74 of budget, load1 12.78 to 18.46. This is a load flake. The task changed no code.
  - The steps the abort skipped, run individually: `--step 70-front-hygiene … 90-report-claims` (all 21 modules from 70 up) exit 0, all passed. `--vitest-only` exit 0: 17133 tests, 0 unexpected failures, 3 known `evaluate-decision.differential` failures (baseline).
  - So every check-step and the vitest phase are green apart from the baseline. baseline-only: yes.
- Mutation attestation: none needed (no code). D-21 is respected: no Stryker run.
- Load during review: 9.7 to 25.3 (1-minute).

