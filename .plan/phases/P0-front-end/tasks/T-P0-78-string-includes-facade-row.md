---
id: T-P0-78
title: "`String.prototype.includes` has a facade row (UTF-16 code-unit search), so `containsValue`'s string branch runs in Lean"
phase: P0
lane: translate
status: done
owner: wf54-impl-T-P0-78
claimed_at: 2026-12-12T19:05:01Z
size: S
priority: normal
depends_on: [T-P0-45]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/string.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "lean/TsLean/String.lean"
  - "lean/TsLean/Tests/**"
  - "proof/TsLeanProofs/JsonPredicates.lean"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-303
---

# T-P0-78 — `String.prototype.includes` facade row

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** wf46-impl-T-P0-45 (2026-12-11), T-P0-45 handoff "Open", filed on the reviewer's finding F5 (wf46-rev-T-P0-45).

## Goal

`json-predicates.ts#containsValue` is extracted since T-P0-45, but its string branch (`value.includes(needle)` on two strings) calls the opaque external `String.prototype.includes`, which Lean cannot run, so no test or proof reaches that branch. Add a facade row: `TsLean.JsString.includes` (ECMA-262 §22.1.3.8, a search over UTF-16 code units, `"".includes("")` is `true`; the optional `position` argument either modelled or refused), a registry row with its FormId, and the translator emission.

## Read first

- `packages/tsir/src/builtins/es/string.ts` (the area file, append-only), how `String.split` / `String.at` are rowed; `lean/TsLean/String.lean`; the Pitfalls of T-P0-45 (UTF-16, never Lean's `String`).

## Acceptance criteria

- [x] `#guard`s against Node for the facade (lone surrogates, astral characters, the empty needle) and a translate test that runs `containsValue` on two strings in Node and in Lean
- [x] the catalogue golden pins the new row; regenerated TSIR goldens → Lean corpus → digest (R3) and DRT pin, changes justified
- [x] `node scripts/check-lean-axioms.mjs TsLean` exits 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T00:00Z · wf54-impl-T-P0-78 · claimed (scope amendment, PROTOCOL §6.3, plan commit on main)
- `touches` += `packages/tsir/src/builtins/forms.ts` (a new call form needs a `FormId` in `FORM_IDS` and its `accepts` rule there; the area file alone only names the form), `packages/tsir/test/builtins-forms.test.ts`, `packages/tsir/test/mutation-forms.test.ts` (the form's accept/reject tests), `spec/components/012-jsstring-semantics.md` and `spec/README.md` (check-step 83 `form-id` requires every `FormId` to be named in EL-COMP-012 §6, so the spec changes and a CCR is needed: `CCR-EL-303` reserved here, §8).
- Overlap check (§3.4): no claimed/in-progress/review/blocked task lists any of these paths; `spec/README.md` Change History is append-only.

### 2026-12-12T19:10Z · wf54-impl-T-P0-78 · claimed (scope amendment 2, PROTOCOL §6.3, plan commit on main)
- `touches` += `proof/TsLeanProofs/JsonPredicates.lean`. Reason: `containsValue_str_str` / `containsValue_str_iff` (T-P0-45) state the string branch through the opaque external `ext_es_String_prototype_includes_db58fa42`, which the regenerated corpus no longer has (the call is now `TsLean.JsString.includes value needle none`); `containsValue_str_iff`'s docstring names this task as the one that identifies the external with the facade. The theorems are restated over `JsString.includes`, so none leaves PROVEN (R3).
- Overlap check (§3.4): no claimed/in-progress/review/blocked task lists the path.

### 2026-12-12T19:40Z · wf54-impl-T-P0-78 · in-progress → review
- Did: the call form `String.includes` (`FORM_IDS` + its `accepts` in `packages/tsir/src/builtins/forms.ts`: a string value receiver, a string or string-literal needle, an optional plain-number position; args 1-2), the catalogue row `lib:es/String#prototype.includes` (`es/string.ts`, ECMA-262 §22.1.3.8, facts unchanged: `throws never`, `result value`), and the `FACADE` row emitting `TsLean.JsString.includes s t (none | (some p))` (monadic: a `frac` position fails `nonIntegral`). The Lean facade already existed (`lean/TsLean/String.lean`, EL-COMP-012 §8, Node-gridded in `GridString.lean`), so `String.lean` is unchanged. **Position: modelled, not refused** (the facade takes `Option JsNum`); a non-number position, a non-string needle (JS `ToString`, RegExp `TypeError`) and a non-string receiver stay the opaque external. Spec EL-COMP-012 1.6 §6 names the form (check-step 83 `form-id`), `spec/README.md` 1.303, CCR-EL-303.
- Plan deviations (justified, Goal and ADR kept): two §6.3 scope amendments, both plan commits on `main` (c8acd016c: forms.ts, the two tsir form test files, spec 012 + README, CCR-EL-303 reserved; 8d5ff4eb6: `proof/TsLeanProofs/JsonPredicates.lean`, whose two string theorems were stated through the removed external). The first amendment's heading timestamp reads `00:00Z` by mistake (it was committed ~19:05Z). The claim commit (ecc5fd578) also added T-P0-78 to `T-BLT-EXIT`'s `depends_on` (D-01 V10: T-BLT-EXIT touches `mutation-catalogue/**`), as T-P0-45/T-P5-09 did. `opaque-entries.test.ts` (T-BLT-21) pinned `String#prototype.includes` as opaque: it moves to the deliberately modelled list with its one form pinned (`INTERPRETED_FORM`), table 10 → 9. `vitest.config.ts`: one `SPAWNING_TESTS` entry (the new Lean-spawning `string-includes.test.ts`; membership only, §8, `npx vitest run tests/vitest-projects.test.ts packages/translate/test/string-includes.test.ts` → exit 0).
- Acceptance:
  - `#guard`s against Node: 18 Node-derived guards in `lean/TsLean/Tests/Facade.lean` (each with Node's answer in the comment: surrogate halves inside a pair, a lone surrogate, astral needles, the empty needle and empty string, clamped/negative/NaN positions, a `frac` position → `nonIntegral`); `lake build TsLean.Tests.Facade` → ok, and a flipped guard (`"😀".includes("\uDE00")` → `false`) fails the build (checked, restored). Translate: `packages/translate/test/unknown-inspection.test.ts` now runs `containsValue` on every pair of 10 strings (`""`, astral, each surrogate half, lone surrogates; 120 new rows incl. non-string needles) in Node and as `#guard`s in real Lean, and asserts the string branch emits `TsLean.JsString.includes value_kind_…` and no external → exit 0 (3 passed). New `packages/translate/test/string-includes.test.ts` (fixture `fixtures/string-includes/`): `has`/`hasFrom`/`inLiteral`/`lowHalf`, 121 + 120 + 6 + 22 rows Node vs Lean, fractional positions labelled `nonIntegral`, a control guard rejected → exit 0 (3 passed).
  - Catalogue golden: `TSL_UPDATE_CATALOGUE_GOLDEN=1 npx vitest run packages/tsir/test/mutation-catalogue.test.ts` → only `String#instance#includes` changes (`forms: [String.includes]`, spec clause) and the String owner's member order. Generators, in order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → only `apps__json-predicates.tsir.json` (the `extCall` becomes `libCall` form `String.includes`, the external declaration is gone, `containsValue`'s effects `throws: false` and `libEffects` += `lib:es/String#prototype.includes`, function `throws: null`); `gen-corpus-lean.mjs` → `JsonPredicates.lean` (`containsValue` is now `{ε : Type}`, the branch is `TsLean.JsString.includes value_kind_3 needle_kind_4 none`) and `External.lean` (the `ext_es_String_prototype_includes_db58fa42` opaque removed); `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 700/700 PROVEN. **Digest claims part (R3)** vs `main`: `summary.theorems`/`proven` 697 → 700; `theorems` += `containsValue_str_absent`, `containsValue_str_empty`, `containsValue_str_low_surrogate` (new PROVEN witnesses, by `rfl`); no theorem left PROVEN, `verdict`/`steps`/`register` unchanged. `containsValue_str_str` / `containsValue_str_iff` are restated over `JsString.includes s t none` (no external, no hypothesis; the `iff` is what T-P0-45's docstring deferred to this task); all `containsValue_*` theorems gain `{ε : Type}` because the function is now fault-polymorphic. DRT pin: `pnpm ts-lean drt --profile pr --out .tmp/drt-repin` → PASS, 22604 cases; copied `pr.json` differs only in `json-predicates.ts`'s `tsirHash` (`containsValue` stays not-run: no `unknown` wire codec, T-P0-45); check-step 80 → exit 0.
  - `node scripts/check-lean-axioms.mjs TsLean` → exit 0 (clean); `… TsLeanProofs` → exit 0 (clean).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: no scripts/package.json/lockfile/lakefile/schema.ts, vitest config membership only).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 680 tasks valid (2 stale-tracker warnings, expected on a branch); `node scripts/check-builtin-ids.mjs` → ok; spec: `check-registries` 0, `check-links` 0, `check-ccr` 0.
- Pre-review gate (each `node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`, one at a time): 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0, 76-lake-proofs 0, 51-lake-tslean-tests 0, 50-lake-tslean 0, 77-regeneration 0, 80-drt-pr 0, 83-builtin-ids 0, 88-census-generality-fresh 0, 90-report-claims 0. Whole suites: `npx vitest run packages/tsir` → 31 files, 1972 passed; `packages/translate` → after the opaque-entries update, the 2 failures it showed (the pinned-opaque `includes` entry) are fixed and `opaque-entries.test.ts` → 32 passed (rest of the suite: 172 files passed); `packages/cli` → 31 files, 879 passed. Extra (not touched, run for safety): `packages/front`, `packages/smt`, `packages/drt` → exit 0; `tests` → only the 3 KNOWN-FAILURE `evaluate-decision.differential` tests fail (baseline). Load 9-15 throughout.
- Implementer mutations (each applied, killing test run, restored): M1 receiver guard removed → `mutation-forms.test.ts`; M2 needle guard removed → `mutation-forms.test.ts`; M3 position guard removed → `mutation-forms.test.ts`; M4 arity max 2→1 → `mutation-forms.test.ts`, `string-includes.test.ts`; M5 `isStrType` accepts any literal → `mutation-forms.test.ts`; M6 catalogue row removed → `builtins-forms.test.ts`, `mutation-forms.test.ts`, `unknown-inspection.test.ts`, `string-includes.test.ts`; M7 FACADE drops the position (always `none`) → `facade.test.ts`, `string-includes.test.ts`; M8 FACADE `monadic: false` → `facade.test.ts`, `string-includes.test.ts`; Lean guard flipped → `lake build TsLean.Tests.Facade` fails. No survivor.
- Diff: `git diff --stat main...HEAD` → 24 files, all inside `touches` (+ the `SPAWNING_TESTS` hunk, §8); no tracker on the branch.
- Open: none. `model-run.ts` has no `String.includes` reference row (a constant initialiser calling it is `Undecided`, the safe default, T-P6-18); add one only if a corpus constant needs it.

### 2026-12-12T19:58Z · wf54-rev-T-P0-78 · review (approved (train))
- Reviewer: wf54-rev-T-P0-78 (not the implementer). Branch rebased onto `main` 3cd05e1bf (main's new commits touch only `scripts/mutation-runner.mjs`, its test and plan files: none of this task's inputs).
- §9.1: diff read against Goal / Read first / acceptance and §7: all 24 files inside `touches` (`vitest.config.ts`: one `SPAWNING_TESTS` entry only, §8); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Not a §7 (a)/(b) diff, not an exit task, `priority: normal` → merge train. Deviations judged: (1) the two §6.3 amendments (c8acd016c, 8d5ff4eb6) are needed (FORM_IDS lives in `forms.ts`; check-step 83 needs the form named in EL-COMP-012 §6; the two JsonPredicates theorems named the removed external), no other in-flight task lists those paths, `check-plan` → 681 valid; (2) the `T-BLT-EXIT` V10 edge is valid (check-plan accepts it); (3) modelling the position is sound: `JsString.includes` clamps like ECMA-262 §22.1.3.8 (NaN/absent → 0, ±∞ clamped) and fails `nonIntegral` on `frac` (never answers differently from Node), as `String.at` does; (4)-(6) accepted as stated. Nit (not blocking): the first amendment heading reads `00:00Z` (the implementer recorded it).
- §9.2 acceptance re-run (not trusting the log): Node re-evaluated all 18 `Facade.lean` guard comments (`node -e` → `true true true false true true false true true false true true false true true true true`, `1.5` → `true` = the labelled `nonIntegral` row): all match; `lake build TsLean.Tests.Facade TsLeanProofs.JsonPredicates` → ok; `npx vitest run` string-includes, unknown-inspection, facade, opaque-entries, mutation-forms, builtins-forms, mutation-catalogue → 7 files, 155 passed; `node scripts/check-lean-axioms.mjs TsLean` → clean, exit 0 (`TsLeanProofs` → clean, exit 0).
- §9.3 independent mutations (each applied alone, restored with `git checkout`): R1 `isStrType` drops the string-literal branch → killed by `mutation-forms.test.ts` (includes) and `string-includes.test.ts` (2 tests); R2 FACADE swaps receiver and needle → killed by `facade.test.ts`, `string-includes.test.ts` (3), `unknown-inspection.test.ts` (2); R3 arity `min: 1 → 0` → killed by `mutation-forms.test.ts`; R4 Lean `JsString.includes` reads absent/NaN position as `+∞` → `lake build TsLean.Tests.Facade` fails (4 guards) and `string-includes.test.ts` fails (2); T1 test mutation: the fractional rows' guard expects `.ok` → `string-includes.test.ts` fails (the labelled rows are really judged). Survivors: none.
- §9.5 R4 after rebase: `gen-tsir-goldens.mjs` → 52 goldens, `gen-corpus-lean.mjs` → 147 files, `pnpm ts-lean verify --gate --report … --digest …` → verdict pass, 700/700 PROVEN, TSL-C3 67.19 %: all byte-identical (no regeneration commit). Digest claims (`jq -S '{verdict, steps, summary, register, theorems}'`) vs `main`: only `summary.proven/theorems` 697 → 700 and the 3 new PROVEN witnesses `containsValue_str_absent/_empty/_low_surrogate`; no theorem left PROVEN, verdict/steps/register unchanged: matches the implementer's justification.
- Pre-merge gate (rebased tree, each check-step one at a time via `node --input-type=module -e '…m.run()…'`): 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 50-lake-tslean 0, 51-lake-tslean-tests 0, 75-lake-corpus 0, 76-lake-proofs 0, 77-regeneration 0, 80-drt-pr 0, 83-builtin-ids 0, 88-census-generality-fresh 0, 90-report-claims 0. Whole suites: `npx vitest run packages/tsir` → 31 files, 1972 passed; `packages/translate` → 173 files, 3180 passed; `packages/cli` → 31 files, 879 passed. Cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan` → 681 valid (2 stale-tracker warnings, expected on a branch); `check-builtin-ids` → ok; spec `check-registries` 0, `check-links` 0, `check-ccr` 0 (299/299); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/string-includes.test.ts` → 10 passed. Load 9-21 throughout.
- `pnpm check` exits 0: left to the merge train's full gate (§9.1 step 4). baseline-only: n/a (no full gate run by the reviewer).
- Verdict: approved (train)
train: ready

### 2026-12-12T20:45Z · wf54-train-3 · review → done (merge train §9.1)
- Train wf54-train-3 carried T-P0-78 alone (stack = branch head 39cd5665d on `main` 3cd05e1bf; no rebase needed). R4 on the stack top: `gen-tsir-goldens.mjs` (52), `gen-corpus-lean.mjs` (147), `pnpm ts-lean verify --gate --report … --digest …` → verdict pass, TSL-C3 67.19 %: all byte-identical, no regeneration commit.
- full gate: train wf54-train-3, `pnpm check` exit 0 ("run-check: all steps passed", 96 steps; vitest 3 failed | 15844 passed, the 3 failures being the KNOWN-FAILURE `evaluate-decision.differential` baseline only). Load 19-32 during the run.
- `main` did not move during the gate.
