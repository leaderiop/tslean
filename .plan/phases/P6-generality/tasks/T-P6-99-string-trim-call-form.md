---
id: T-P6-99
title: "`String.prototype.trim` (`trimStart`, `trimEnd`) is a call form, not an opaque external that may throw: tempo's `date()`"
phase: P6
lane: translate
status: done
owner: wf136-impl-T-P6-99
claimed_at: 2026-12-23T10:11Z
size: S
priority: critical-path
depends_on: [T-P6-90]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/opaque-entries.test.ts"
  - "packages/translate/test/string-trim.test.ts"
  - "packages/translate/test/fixtures/string-trim/**"
  - "lean/TsLean/Tests/Facade.lean"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-372
---

# T-P6-99 — `String.prototype.trim` as a call form

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf134-impl-T-P6-90, from the census of T-P6-90 (what still refuses tempo's `date()`).

## Goal
`s.trim()`, `s.trimStart()` and `s.trimEnd()` on a string are interpreted by `TsLean.JsString.trim`, `trimStart` and `trimEnd`, which exist (EL-COMP-012 §9, `lean/TsLean/String.lean`), and throw nothing.

## Why
With T-P6-90, tempo's `fromISO` is extracted and `date()` (`src/date.ts:41`) is refused `TSL-E240`: "throws 2 distinct types (an error built by `new Error(...)` …; an unknown value (an opaque external call may throw anything))". The one external it calls is `date.trim()`. 46 declarations of tempo carry that refusal, the whole D-13 §6 core among them (`monthDays`, `yearDays`, `addDay`, `sameDay`, `diffDays`). Measured on a scratch copy of the library with `date = date.trim()` replaced by `date = date`: `date` and the whole core are extracted, 64 values against 19. T-P6-03b waits on this task.

## Read first
- T-P0-78 (`String.includes`: the same change for another member), `packages/tsir/src/builtins/es/string.ts`, `packages/tsir/src/builtins/forms.ts` (§8.1 hub), `packages/translate/src/facade.ts` (§8.1 hub), `packages/translate/src/model-run.ts` (what it does with a form it does not run), EL-COMP-012 §6 and §9

## Instructions
1. One form per member, a primitive string receiver, no argument. The white space is the set of ECMA-262 §22.1.3.32 (WhiteSpace and LineTerminator), U+FEFF included.
2. Node-vs-Lean rows for each member: each white space code unit at both ends and inside, U+200B (not white space), the empty string, a string of white space only, lone surrogates.
3. Any corpus function that calls `trim` loses its external: regenerate the goldens, the Lean corpus and the digest when they change, and amend `touches` first (§6 step 3; D-22 for the DRT mutation report).

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/string-trim.test.ts packages/translate/test/facade.test.ts packages/tsir` → exit 0, the rows of instruction 2 among them
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [x] Hand-applied mutants of the new rows are killed
- [x] `npx vitest run packages/front packages/translate` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- `padStart`, `normalize` and the other string members without a form.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T11:23Z · wf136-impl-T-P6-99 · in-progress → review
- Did (commit `0421fef1a`):
  - three call forms, `String.trim`, `String.trimStart` and `String.trimEnd`: no argument, over a string or string-literal receiver, no throw (`forms.ts`, `es/string.ts`); emitted pure as `TsLean.JsString.trim`, `trimStart`, `trimEnd` (`facade.ts`). The Lean functions are unchanged.
  - the doc comment of `jsonStringifyShape` says that a call that may answer `undefined` is refused `TSL-E214` (T-P6-94) and only the others stay the opaque external.
  - EL-COMP-012 1.12 §6 and §9, CCR-EL-372.
  - rows (instruction 2): `string-trim.test.ts` runs 25 white space units and 25 others at both ends and inside, U+200B, the empty and the all-white string and lone surrogates, for each member, in Node and in Lean. One test compares the white space list with the running engine over all 65536 code units. `Facade.lean` has 18 guards.
- tempo, D-13 §6 core, before → after: `date`, `monthDays`, `yearDays`, `sameDay`, `addDay`, `diffDays`, `dayOfYear`: `TSL-E240` → **extracted**, translated and built in Lean. No next refusal: none of the seven is refused.
  - All tempo: values extracted 19 → 64 of 123; no `TSL-E240` is left of 46. 45 of the 46 are extracted; `nearestDay` is now `TSL-E214` (`addDay`, which reads the host clock, is called in a loop: H-18, T-P6-60). TSL-C3: tempo 16.22 % → 46.62 %, the corpus 14.29 % → 22.86 %.
  - `ts-lean verify --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json` (workspace in `.tmp`) → exit 0, `lake build` ok, axiom audit clean, verdict pass, 69/148 end to end: the census figure.
- Acceptance, on the branch rebased onto `206f7e50b`:
  - `npx vitest run packages/tsir packages/front packages/translate tests/{vitest-projects,check-builtin-ids,mutation-scope,check-plan}.test.ts` → exit 0, 466 files, 15397 passed. It contains the first and the fifth acceptance commands.
  - `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0, no file changed (no corpus function calls `trim`)
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census
  - `pnpm check` → deferred to §9 step 5
- Cheap gates → exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-99`, `check-registries`, `check-links`, `check-ccr`, `gen-loop-examples.mjs --check`, `gen-lean-tokens.mjs --check`, `check-lean-axioms.mjs TsLean`, `drt-mutation.mjs --check-fresh`.
- Pre-review gate, one module each with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0: 10, 11, 12, 14, 50, 51, 52, 53, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 79, 82, 83, 84, 85, 86, 88, 89, 90. Also `npx vitest run packages/smt packages/cli/test/{verify,adapters-corpus}.test.ts` (with `packages/tsir` and the two translate files) → exit 0, 2492 passed.
- Mutations (11 applied by hand, 11 killed):
  - receiver `null` check removed; string test removed; one argument admitted → `mutation-forms.test.ts`
  - the form of `trim` built with the id of `trimStart`; the row of `trimStart` given the form of `trimEnd`; the row of `trimEnd` with no form → `builtins-forms`, `mutation-forms`, `string-trim`
  - facade `trim` → `trimStart`, `trimStart` → `trimEnd`, `trimEnd` → `trim`, `trim` made monadic → `facade.test.ts`, `string-trim.test.ts`
  - U+202F dropped from `isWhiteSpace` (`String.lean`, reverted) → `lake build TsLean.Tests.Facade`
- hub packages/tsir/src/builtins/forms.ts, hub packages/translate/src/facade.ts: no co-holder, so no `git merge-tree` run. New rows and one new local function; the only existing text changed is the comment above.
- Tree: `80d87087f37064d855322f9ff68cd39e4de019a5` (before this entry), base `206f7e50b`
- Baseline-only: n/a (no full check run)
- Regenerated artifacts: the generality census (`census.json`, `report.md`); goldens, Lean corpus and digest unchanged. The catalogue golden of `packages/tsir` is regenerated (three rows gain a form and their clause).
- Touches: +`packages/translate/test/opaque-entries.test.ts` by a plan commit on `main` before the edit (its table pinned `String#trim` as opaque); the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry.
- Flakes: none
- Deviations: none. Instruction 3 did not apply (no corpus function calls `trim`).
- Open (not blocking): a string-enum receiver (`" a" | "b "`) keeps the opaque external, like the other `String` forms. The comments of `lean/TsLean/String.lean` (outside touches) still cite other clause numbers for `trim`. The model run has no row for the three forms (`undecided`, a loud refusal), as for `String.includes`; a constant such as `" a ".trim()` does not need it, it is emitted and builds.
- Next: T-P6-03b is unblocked when this lands.

### 2026-12-23T11:51Z · wf136-rev-T-P6-99 · review → review (approved, train)
- Verdict: **approved (train)**. Head reviewed `9394dfc87`, base `206f7e50b` = `main` (the rebase is a no-op, so the tree reviewed is the final one).
- Diff: three forms, three facade rows, the spec text and the tests; inside `touches` (`--touches-diff` exit 0), tracker diff empty, hub edits are additions only (one comment corrected), no co-holder. The `opaque-entries.test.ts` amendment is on `main` (`4c7aed740`) before the edit. No deviation.
- Acceptance re-run, each exit 0: `npx vitest run packages/translate/test/string-trim.test.ts packages/translate/test/facade.test.ts packages/tsir` (2179 passed); `gen-tsir-goldens.mjs --check`; `gen-corpus-lean.mjs --check`; `tsl-census.mjs --corpus generality --check`; `npx vitest run packages/front packages/translate` (422 files, 12981 passed).
- tempo re-measured with `ts-lean verify --project` in a fresh workspace: exit 0, 69/148 = 46.62 %, values 64/123; the seven core functions are extracted, translated and built; `nearestDay` is `TSL-E214`.
- Cheap gates, exit 0: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`, `gen-loop-examples.mjs --check`, `gen-lean-tokens.mjs --check`, `check-lean-axioms.mjs TsLean`, `drt-mutation.mjs --check-fresh`.
- Check-steps, exit 0: 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 86, 88. Train-bounce guards with `check-builtin-ids` and `check-plan` tests: exit 0, 10 files, 583 passed.
- R4: the generality census is the one listed regenerated artifact; its `--check` is green on this tree. Goldens and Lean corpus unchanged; the digest is not regenerated (no input of it changed).
- Mutations (15 applied by hand, 15 killed, tree restored): every receiver accepted; every receiver rejected; one argument admitted; `trimEnd` built with the id of `trim`; the `trimStart` row with no form; the `trimEnd` clause changed; facade `trimEnd` → `trimStart` and `trimStart` → `trim`; Lean: U+FEFF dropped, U+200B admitted, `trim` = `trimStart`, U+2028 dropped, `trimEnd` not reversed back; tests: U+180E listed as white space, the control guard made correct.
- Throwaway probe: chained calls, a `map` callback, a template, a narrowed union and a `??` receiver take the forms and throw nothing; 15 guards over template, comparison and `??` agree with Node (the 5 `map` guards were ill-typed in the probe itself and prove nothing). A string-enum receiver and `trimLeft` stay the opaque external, as the spec says.
- Not blocking: (1) the census groups the `nearestDay` refusal under the construct key `line 44`, because `constructOf` (`scripts/lib/census-generality.mjs`, outside touches) cuts the message at its line prefix; no figure depends on it. (2) `string-trim.test.ts` has raw U+200B and U+FEFF characters in a few literals where escapes would be readable.
- Baseline-only: n/a (no full check run; `pnpm check` is the train's, its line stays unticked)
- Flakes: none

train: ready

### 2026-12-23T13:14Z · wf136-train-2 · review → done (merge train, §9.1)
- full gate: train wf136-train-2, `TSL_CHECK_PROFILE=ci pnpm check` → exit 1, vitest the only step not ok (97 others ok): 649 of 651 files, 18159 passed, 4 failed: the 3 known `evaluate-decision.differential` tests and one load flake (below); baseline-only: yes apart from that flake. It skips check-step 68 and the 6 Stryker-starting test files (§14).
- Flakes: `packages/front/test/scale-sweep.test.ts` > "10,000 interfaces, each with an object literal of its record, are extracted in time linear in n": growth 5.05 against a bound of 5. Load (1 minute) at the failure: not recorded; 6.73 at the start of the gate, 11.08 shortly after its end (15-minute average 11.36). Re-run alone once (§11 rule 10): the file passes, 32 of 32, load 11.08 before and 10.47 after. Not the train's: three more measured runs of the case on the stack and on `main` 77181ca32, alternating at load 8.5 to 9.6, give growth 3.49, 3.77, 3.71 and 3.52, 3.72, 3.74; in the failing run the checker pass alone took twice as long (3519 ms against about 1700).
- Train: T-P6-99, then T-P6-93, stacked on `main` 77181ca32; the gate ran on the top of the stack, 40bd53dd6. `main` then moved by plan commits only (T-TRK-47 claim and amendments, to e935491f1); the stack was rebased onto it without conflict, and `check-plan`, `tests/check-plan.test.ts`, `typecheck:packages` and the `--check` of the generators below were re-run on the result → exit 0.
- train wf136-train-2 resolves append-only conflict (`spec/README.md`): every entry kept, CCR-EL-372 moves from revision 1.377 to 1.378, above T-P6-101's CCR-EL-373. `check-registries`, `check-links`, `check-ccr` → exit 0.
- R4 on the top of the stack: `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0; the generality census regenerated there is byte-identical to the committed one, so there is no regeneration commit. `drt-mutation.mjs --check-fresh` → exit 0.
