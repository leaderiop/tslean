---
id: T-P2-138
title: "Interpret Map#get through the library instead of an opaque external, and drop the MapGetSpec hypothesis of the GroupByHead theorems"
phase: P2
lane: translate
status: review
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
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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
