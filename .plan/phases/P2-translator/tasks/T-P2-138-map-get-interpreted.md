---
id: T-P2-138
title: "Interpret Map#get through the library instead of an opaque external, and drop the MapGetSpec hypothesis of the GroupByHead theorems"
phase: P2
lane: translate
status: done
owner: wf122-impl-T-P2-138
claimed_at: 2026-12-22T03:10:12Z
size: S
priority: normal
depends_on: [T-P2-31]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/collections.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/GroupByHead.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - ".reports/tsl/drt/pr.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/verify.test.ts"
  - ".reports/tsl/verify/report.json"
  - "scripts/drt-mutation.mjs"
  - "tests/drt-mutation-survivors.test.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/tsir/test/map-get-form.test.ts"
  - "packages/translate/test/map-get-interpreted.test.ts"
  - "packages/translate/test/fixtures/map-get-interpreted/**"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/README.md"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/map-get-ownership.test.ts"
  - "packages/front/test/fixtures/map-get-ownership/**"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/fixtures/nested-option/externals/input.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - ".reports/tsl/drt/divergences.json"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/unknown-record-entries.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/test/mutation-emit-facade.test.ts"
  - "packages/front/test/collection-constructors.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-354
---

# T-P2-138 — Interpret `Map#get`, drop `MapGetSpec`

> Filed by wf54-impl-T-P2-31 (PROTOCOL §6 step 5) from T-P2-31's open candidates, at the review of 2026-12-12 (wf54-rev-T-P2-31).

## Goal
`m.get(k)` lowers to the library's `JsMap.get` (`getM` over number keys), as T-P2-26 did for `Number.is*`, so `group-by-head#groupByHead` and `field-path-project#groupByHead` no longer call the opaque corpus external `ext_es_Map_prototype_get_*`, and the 6 theorems of `proof/TsLeanProofs/GroupByHead.lean` that take the named hypothesis `MapGetSpec` hold without it.

## Why
T-P2-31 extracts the get-then-push builder but keeps `Map.prototype.get` opaque: the proofs assume `MapGetSpec` (digest `theoremsWithExternalHypotheses` 0 → 6, register entry `h:TsLeanProofs.GroupByHead.MapGetSpec: external-hypothesis`), and the DRT oracle cannot run the external, so 142 of 200 `group-by-head#groupByHead` cases are `none:external` (out of model).

## Read first
- `.plan/phases/P2-translator/tasks/T-P2-31-local-builder-rebinding.md` (handoff, deviation 4) and `.plan/reports/P2-proof-port/T-P2-31.md`
- `.plan/phases/P2-translator/tasks/T-P2-26-number-predicates-interpreted.md` (the same move for `Number.is*`)

## Deliverables
- a library form for `Map#get` (and `ReadonlyMap#get`) with its Lean term; the corpus loses `ext_es_Map_prototype_get_*`;
- `GroupByHead.lean` / `FieldPathProject.lean`: `MapGetSpec` and `mapGetSpec_satisfiable` deleted, every theorem that took it proven without it;
- regenerated TSIR goldens → Lean corpus → digest → DRT pin (the `none:external` cases of `groupByHead` become in-model).
- the three `apps/group-by-head.ts#groupByHead` entries of `EQUIVALENT` in `scripts/drt-mutation.mjs` (registered by T-P4-28 because the opaque `Map#get` answers `none` in the oracle) are removed once `Map#get` is interpreted, and their `REGISTERED` pin in `tests/drt-mutation-survivors.test.ts` with them (the mutants become killable; a kept entry is a WRONG EQUIVALENCE CLAIM of the full run and of the reviewer's DRT mutation sample).

## Acceptance criteria
- [x] `rg MapGetSpec proof/ lean/` prints nothing; `lake build TsLeanCorpus TsLeanProofs` exit 0; `check-lean-axioms` clean on the three libraries
- [x] digest claims part: `theoremsWithExternalHypotheses` back to 0, no theorem leaves `PROVEN`; every change justified in the handoff (§8 R3)
- [x] DRT re-pin after the other generators: check-step 80 exit 0, `group-by-head#groupByHead` has no `none:external` case
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `Map#get` returns the STORED value (the same array): interpreting it must not change the T-P2-31 write-back conditions (spec 007 §4a, the holder rule).

## Out of scope
- `splice` (T-P2-139), builders in lambda bodies (T-P2-140).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T07:11Z · wf122-impl-T-P2-138 · in-progress → review
- Did:
  - `packages/tsir/src/builtins/forms.ts`, `es/collections.ts`: call form `Map.get` for `Map#get` and `ReadonlyMap#get` (key string, number or boolean; argument of that kind; result `V | undefined`). Values that may be `null`, and maps keyed by a literal type, keep the opaque external.
  - `packages/translate/src/facade.ts`: `TsLean.JsMap.get`, or the fallible `getM` over number keys. `expr.ts` (`elementOptionOf`): a map of `V | undefined` is joined, so a stored `undefined` and an absent key are one value. `model-run.ts`: the reference row.
  - `packages/front/src/ownership/local.ts`: R-Escape made the receiver of any `libCall` escape whole, while an `extCall` receiver was only read. With `Map#get` a `libCall`, `groupByHead` was refused `TSL-E300`. Both kinds of ES call now go through the catalogue row; a `pkg:` model keeps the whole escape, and a primitive receiver (`s.split(".")`) stays borrowed. The T-P2-31 write-back conditions (`receiver-mutation.ts`) are untouched.
  - proofs: `MapGetSpec`, `mapGetSpec_satisfiable`, `ReadonlyMapGetSpec`, `readonlyMapGetSpec_satisfiable` deleted; all 15 theorems that took one hold without it.
  - `scripts/drt-mutation.mjs`: the three `groupByHead` equivalences removed, with their pin.
  - spec: EL-COMP-015 1.8 (CCR-EL-354); `spec/README.md` 1.361.
- Acceptance:
  - `rg MapGetSpec proof/ lean/` → exit 1, prints nothing; `lake build TsLeanCorpus TsLeanProofs` → exit 0; `node scripts/check-lean-axioms.mjs` on `TsLean`, `TsLeanCorpus`, `TsLeanProofs` → exit 0 each, clean
  - digest claims part: `theoremsWithExternalHypotheses` 15 → 0; see *Regenerated artifacts*
  - check-step `80-drt-pr` → exit 0; `group-by-head#groupByHead` 200 cases, ok 58 → 200, `none:external` 142 → 0; no `none:external` case left in the whole pin
  - `pnpm check` exits 0: deferred to §9 step 5
- Pre-review gate:
  - `npx vitest run packages/tsir packages/translate packages/front tests/vitest-projects.test.ts` → 14514 passed, 5 failed, all pins of the catalogue rows and forms that `Map.get` joins; updated, and the whole `packages/tsir` suite plus the touched translate and front files re-run → 46 files, 2327 passed. The full check below ran all of them on the final sources.
  - `npx vitest run packages/cli tests/drt-mutation-survivors.test.ts tests/drt-mutation-post-state.test.ts` → 45 files, 1015 passed
  - check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 77, 78, 79, 80-drt-pr, 83, 84, 85, 88, 89, 90 → exit 0 each
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P2-138`, `check-registries`, `check-links`, `check-ccr` → exit 0
- Full check (§7 exception (a), `scripts/**`): `pnpm check` run once → exit 1. Every step passed except vitest: 17677 passed, 4 failed. Three are the known `evaluate-decision.differential` tests. The fourth was my own new assertion in `packages/cli/test/verify.test.ts`, which demanded an empty hypothesis list of theorems that have input premises (`h :: t ∈ tails`). Fixed (test file only) and confirmed by the `packages/cli` run above; the full check was NOT run a second time, so no full run is green on the final commit yet.
- Tree: c4d1b585a03e588fd548f96959801e041484c007 (before this entry); base c1be267bb
- Baseline-only: no for the one full run (the assertion above); with that fix only the 3 known tests are expected to fail
- Probes: 26 hand-applied mutants, 26 killed, 0 survivors.
  - `forms.ts` / `collections.ts` (13): form dropped from the row; receiver alias not followed; non-map receiver accepted; null receiver; key-kind check removed; argument-kind check removed; missing-argument guard removed; value alias not followed; null-value check removed; result alias not followed; `none` not compared; result type not compared; `V | undefined` payload not unwrapped → `packages/tsir/test/map-get-form.test.ts`
  - `facade.ts` (4): key always string; `getM` never used; `elementResult` dropped → `packages/translate/test/map-get-interpreted.test.ts`; null receiver type → `facade.test.ts`
  - `expr.ts` (2): map branch removed; refusal wording → `map-get-interpreted.test.ts`
  - `model-run.ts` (3): non-map guard; key equality; `ELEMENT_COST` note → `map-get-interpreted.test.ts`
  - `local.ts` (4): `libCall` not read; `pkg:` model read too; null-receiver guard; primitive receiver → `packages/front/test/map-get-ownership.test.ts`
- DRT mutation: `node scripts/drt-mutation.mjs --jobs 6` (full run) → exit 0, `600 mutants: killed 416 (4 by the nightly profile), survived 0, equivalent 6, uncompared 171, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %`. Against the previous report exactly three mutants change status, survived → killed: `groupByHead:const+1:1`, `const-1:1`, `if-negate:1`. `--check-fresh` → fresh. This diff changes the equivalence register of `scripts/drt-mutation.mjs`, so the §9 sampling exception applies to the reviewer.
- Regenerated artifacts: TSIR goldens (`group-by-head`, `field-path-project`), Lean corpus (`External.lean` loses its last two externals), digest, verify report, DRT pin. Claims part, every change: register loses the two `h:…MapGetSpec` / `h:…ReadonlyMapGetSpec` entries; `theoremsWithExternalHypotheses` 15 → 0; `proven` / `theorems` 958 → 956 and `theoremsAboutNoDeclaration` 184 → 182, because the two `…_satisfiable` lemmas about the deleted hypotheses are deleted. `mapGetSpec_satisfiable` is named by the Deliverables; `readonlyMapGetSpec_satisfiable` is not, and is its `ReadonlyMap` twin. No other theorem leaves `PROVEN`. Generality and qadi censuses unchanged.
- Hubs: `hub packages/tsir/src/builtins/forms.ts`, `packages/translate/src/facade.ts`, `packages/translate/src/expr.ts`: clean (shared 1/2, no co-holder)
- Flakes: none
- Evidence: `.reports/tsl/drt/pr.json`, `.reports/tsl/drt/mutation.json`, `.reports/tsl/verify/report.json`
- Deviations: 1. estimate miss: `expr.ts`, `model-run.ts` and a second package (`packages/front/src/ownership/local.ts`) were added to `touches` on `main` before each edit. 2. The R-Escape change covers every ES `libCall`, not only `Map.get`, so a builder read by `find` or `at` and then written is admitted as it already was for `findLast`; no golden and neither census moved because of it. 3. `.reports/tsl/drt/divergences.json` and `.reports/tsl/census/generality/**` are in `touches` but unchanged.
- Open: none
- Next: for the reviewer, the ownership change (deviation 2) is the part that can admit more programs; probe it first.

### 2026-12-22T07:36Z · wf122-rev-T-P2-138 · review → in-progress (changes requested)
- Findings:
  - [ ] **F1 (R-Escape regression, `packages/front/src/ownership/local.ts`, `scanExpr`, the `extCall` / ES `libCall` branch).** For a receiver rooted at a local, the calls inside the receiver's place are never scanned. On `main` a `libCall` receiver went through `scanChildren` → `scanExpr`, which scans an index key (`scanCalls(expr, except)`: "the index key and any call in the place are still examined"). On the branch `ts[f(y)]?.slice(0)` and `ts[f(y)]?.get(k)` drop the escape of `y` through `f`. This admits a program `main` refuses, in a normal extraction:
    ```ts
    function keepIn(r: readonly number[], n: number): { readonly held: readonly number[]; readonly at: number } { return { held: r, at: n } }
    function mkUser(ts: readonly (readonly number[])[]): number[] {
      const y: number[] = [1]
      const kept = ts[keepIn(y, 0).at]?.slice(0)
      if (kept === undefined) return [2]
      return y
    }
    export function useUser(ts: readonly (readonly number[])[]): number { const d = mkUser(ts); d.push(7); return d.length }
    ```
    `useUser`: `main` `local.ts` → refused `TSL-E313` (raw analysis `TSL-E300`); branch → extracted, because `mkUser` is now judged to have a fresh result although `y` was handed to a retaining callee. Also, in the raw analysis, `const y: Row = { n: 1 }; const kept = t[cb(y)]?.slice(0); y.n = 9` (and the same with `?.get(k)`): `main` `TSL-E300`, branch none. No wrong VALUE was demonstrated in a fully extracted program; the defect is the lost escape. Deviation 2 does not cover it: it is not "a builder read by `find` or `at` and then written". `extCall` receivers had the same hole before this task (read from the code: same branch); the fix closes both.
    Fix (tried by the reviewer): in the rooted-receiver case call `scanCalls(expr.receiver, except)` before the conditional `escape`. With it the probe file's results equal `main`'s and the whole `packages/front` suite passes (the one failure was the reviewer's own probe file, run without its output variable).
  - [ ] **F2 (test).** Add to `packages/front/test/map-get-ownership.test.ts`: the raw `TSL-E300` for `t[cb(y)]?.slice(0)` and `?.get(k)` followed by `y.n = 9`, the `findLast` twin (`extCall`), and `useUser` refused `TSL-E313` in the normal run. Record the mutant "`scanCalls` of the receiver removed → killed". No current test sees F1.
  - [ ] **F3.** Re-run the pre-review gate for `packages/front`, and check-steps 71-census-freshness, 72 and 88, after the fix. The §7 (a) full check has no green run yet; its second run is available to confirm.
- Reviewed and accepted:
  - Diff against Deliverables / Out of scope / Pitfalls; tracker diff empty. Deviations 1, 3, 4 (the `ReadonlyMap` twin of a deleted lemma) and 6 accepted; deviation 2/3 (all ES library calls) accepted in principle: `sliceThenSlot` and `nestedSlotThenRow` are newly admitted and sound (the copy or the part does not see a write to the builder's own slots), and the modelled callback forms never pass the array itself as a parameter.
  - `rg MapGetSpec proof/ lean/` → prints nothing; `lake build TsLeanCorpus TsLeanProofs` → exit 0; `check-lean-axioms` on the three libraries → clean.
  - Digest claims part against `main`: exactly the changes the handoff lists.
  - `check-front-hygiene`, `check-plan`, `--touches-diff T-P2-138`, `check-registries`, `check-links`, `check-ccr`, `typecheck:packages`, `drt-mutation --check-fresh` → exit 0.
  - Probe of `Map.get` over aliased, nested, field and chained number / boolean / `V | undefined` maps: right key constructor, `getM` over number keys, joined; elaborates in Lean.
- Mutations: 8 independent, 8 killed (local.ts: slot sharing inverted, `libCall` not read as a row, discard check dropped, arguments not scanned; facade.ts: `getM`/`get` swapped, `elementResult` dropped; model-run.ts: first entry returned; forms.ts: null values admitted). The discard and argument mutants survive the task's own tests and are killed by `packages/front/test/ownership-local.test.ts`.
- Not run (a bounce, §9): check-step 80, the full `node scripts/drt-mutation.mjs` run and the full `pnpm check`. The next review owes the first two; the diff changes `scripts/drt-mutation.mjs`, so it is a solo exception (§7 (a), §9 step 5), not a train task.

### 2026-12-22T08:38Z · wf122-impl-T-P2-138 · in-progress → review
- Did (commit 5f75d4568):
  - F1: `packages/front/src/ownership/local.ts`, `scanExpr`, the `extCall` / ES `libCall` branch: a receiver rooted at a local now goes through `scanCalls(expr.receiver, except)` before the conditional escape, for both kinds of call and also when the result is discarded.
  - F2: `packages/front/test/map-get-ownership.test.ts` and its fixture: raw `TSL-E300` for `t[cb(y)]?.slice(0)`, `?.get(k)` (both `libCall`) and `?.findLast(...)` (`extCall`) followed by `y.n = 9`; `useUser` refused `TSL-E313` in the normal run.
  - F3: gates and the second full check below.
- Acceptance:
  - acceptance lines 1 to 3: not re-run by separate commands; the fix changes no golden, Lean file, proof, digest or DRT pin, and the full check below re-checked them. Their results are in the first entry.
  - `pnpm check` exits 0: box left to §9 step 5 (run below)
- Pre-review gate:
  - `npx vitest run packages/front` → exit 0, 187 files, 9048 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` for 71-census-freshness, 72-tsir-goldens, 88-census-generality-fresh → exit 0 each
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P2-138`, `check-registries`, `check-links`, `check-ccr`, `node scripts/drt-mutation.mjs --check-fresh` → exit 0 each
- Full check (§7 exception (a), second and last run, on commit 5f75d4568): `pnpm check` → exit 0, `run-check: all steps passed`; vitest 17680 passed, 3 failed, all three the known `evaluate-decision.differential` tests
- Tree: 2f6b1e5d93eed923d5b524a0fdd7f7ecca21c145 (before this entry, which changes only this file); base c1be267bb, not rebased: `main` has moved since
- Baseline-only: yes
- Probes: 4 hand-applied mutants of the changed branch, 4 killed, 0 survivors.
  - `scanCalls` of the receiver removed → `map-get-ownership.test.ts`, "the calls in the receiver's index key are examined" and "a local kept by a call in the receiver's index key is no fresh result"
  - conditional escape removed → `map-get-ownership.test.ts` ("a value the builder holds may not", "a kept result hands out a part") and `ownership-local.test.ts`
  - primitive-receiver guard removed → `map-get-ownership.test.ts`, "a kept result hands out a part"
  - discard guard removed → `ownership-local.test.ts`, "a kept built-in result that may hold the receiver's values"
  - throwaway probes, not committed: `t[cb(y)]?.sort()` kept (operand scanned twice) and `t[cb(y)]?.slice(0)` discarded, each then `y.n = 9` → exactly one `TSL-E300` each
- Regenerated artifacts: unchanged by this fix
- Hubs: not touched by this fix; merge-tree check not repeated
- Flakes: none
- Evidence: commit 5f75d4568
- Deviations: none new
- Open: none
- Next: the reviewer still owes check-step 80 and the full `node scripts/drt-mutation.mjs` run (solo exception).

### 2026-12-22T16:50Z · wf122-rev-T-P2-138 · review → done (approved, train: solo)
- Solo exception: the diff touches `scripts/drt-mutation.mjs` (§7 (a)).
- F1, F2, F3 of the previous review: resolved by the `scanCalls(expr.receiver, except)` call and its two tests. Tracker diff empty; `--touches-diff` clean.
- Acceptance, re-run:
  - `rg MapGetSpec proof/ lean/` → prints nothing; `lake build TsLeanCorpus TsLeanProofs` → exit 0; `check-lean-axioms` on `TsLean`, `TsLeanCorpus`, `TsLeanProofs` → clean
  - digest against `main`: `theoremsWithExternalHypotheses` 15 → 0; `theorems` / `proven` 958 → 956, the two deleted `…_satisfiable` lemmas; the two `h:…MapGetSpec` register entries gone; no other claims change
  - check-step `80-drt-pr` → exit 0; `group-by-head#groupByHead` 200 cases, ok 200; no `none:external` in the pin
  - full gate, on the merged content: tree 2e8c1f696050c38e7a6a2851a69f0f46285c35c0 (rebased onto 077eadd6d; only this entry changes after it): `TSL_CHECK_PROFILE=ci pnpm check` (§14, owner 2026-12-22) → exit 0, `run-check: all steps passed`; vitest 17454 passed, 3 failed, all three the known `evaluate-decision.differential` tests
  - earlier full gates: `main` moved three times into a package this diff touches, and §9 step 3 then asks for the gate again. On 57186b069 → exit 0. On c8a409139 (T-P6-65) → exit 1: the 3 known tests plus two load flakes, see *Flakes*. On c99ea4d7b (T-P6-77) → exit 0. On 077eadd6d (T-P6-80) → the run above
  - `TSL_CHECK_PROFILE=local npx vitest run tests/drt-mutation-post-state.test.ts` (excluded by the `ci` profile, owed because `scripts/drt-mutation.mjs` changes) → 45 passed
- DRT mutation (full command, §9 exception): `node scripts/drt-mutation.mjs --jobs 6` → exit 0, `600 mutants: killed 416 (4 by the nightly profile), survived 0, equivalent 6, uncompared 171, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %`; the report it wrote is byte-identical to the committed one. That run was made on 86205ad23, before `main` gained the DRT harness changes of T-P6-77 and T-P6-80; `--check-fresh` exits 0 on the final tree. D-22 M5 fields checked: `selection` [], `pr`, 200 cases, errors 0, survived 0, ids equal to `--list`.
- drt-mutation: reviewer sampled 142 on the tree rebased onto c99ea4d7b (T-P6-77 included, T-P6-80 not): every `group-by-head`, `field-path-project` and post-state mutant (92) plus 50 by `sha256(<task id> + <mutant id>)`, written to a scratch `--out` → exit 0, survived 0, errors 0, every status equal to the committed report
- Cheap gates on the rebased tree: `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr` → exit 0
- R4: TSIR goldens, Lean corpus and digest regenerated after each rebase → no change
- Rebase conflicts: `spec/README.md` Change History only (append-only), against T-P6-77 and T-P6-80; both entries kept, CCR-EL-354 is now revision 1.363
- Mutations (fix branch of `local.ts`): 7 run, 5 killed, 2 survived.
  - killed: receiver `scanCalls` removed; run for `libCall` only; run for `extCall` only; conditional escape removed; `pkg:` models read as rows
  - survived, equivalent: `returnsOperand` guard dropped (that operand is scanned whole just below)
  - survived, **not equivalent, test gap**: `scanCalls` run only when the result is kept. The whole `packages/front` suite passes with it. The committed code is right: a probe with `t[cb(y)]?.slice(0)`, `?.get("a")` and `?.findLast(…)` discarded, then `y.n = 9`, gives raw `TSL-E300` for all three, and none under the mutant. No committed test pins the discarded form. Not blocking: the behaviour is correct and at least as strict as `main`'s; a discarded-result case in `map-get-ownership.test.ts` closes it.
- Probe against `main`'s `local.ts` (8 functions): the same raw results but two. `findLast` discarded is now refused (the old `extCall` hole). A nested `g.get("a")?.get("b")` followed by a `set` on `g` is now admitted, which is sound (the write replaces a slot, not the row read).
- Hubs: `expr.ts`, `facade.ts`, `forms.ts` (translate, tsir): no conflict in any rebase
- Baseline-only: yes
- Flakes (gate on c8a409139 only, 1-minute load 37 when it was read): `packages/cli/test/drt-gate.test.ts` "leakyExit (shared worker, 3 cases)" (seen before, e.g. T-P6-67, T-P6-77) and `packages/cli/test/report.test.ts` F6 default-stack child (hook timeout). Each file re-run alone once: 44 passed (load 28), 69 passed (load 21). Neither failed in the two later gates.
