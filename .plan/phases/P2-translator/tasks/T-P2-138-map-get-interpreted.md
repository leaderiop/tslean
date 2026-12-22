---
id: T-P2-138
title: "Interpret Map#get through the library instead of an opaque external, and drop the MapGetSpec hypothesis of the GroupByHead theorems"
phase: P2
lane: translate
status: in-progress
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
- [ ] `rg MapGetSpec proof/ lean/` prints nothing; `lake build TsLeanCorpus TsLeanProofs` exit 0; `check-lean-axioms` clean on the three libraries
- [ ] digest claims part: `theoremsWithExternalHypotheses` back to 0, no theorem leaves `PROVEN`; every change justified in the handoff (§8 R3)
- [ ] DRT re-pin after the other generators: check-step 80 exit 0, `group-by-head#groupByHead` has no `none:external` case
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `Map#get` returns the STORED value (the same array): interpreting it must not change the T-P2-31 write-back conditions (spec 007 §4a, the holder rule).

## Out of scope
- `splice` (T-P2-139), builders in lambda bodies (T-P2-140).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
