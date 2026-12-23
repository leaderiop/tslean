---
id: T-P6-93
title: "An overload implementation with a defaulted or destructuring parameter, or no result annotation, is lowered: `format` and `parse` of tempo"
phase: P6
lane: front
status: in-progress
owner: wf136-impl-T-P6-93
claimed_at: 2026-12-23T05:05Z
size: S
priority: normal
depends_on: [T-P6-85, T-P6-86, T-P6-81, T-P6-87, T-P6-90]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/default-params.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/test/overload-implementations.test.ts"
  - "packages/front/test/fixtures/overload-implementations/**"
  - "packages/translate/test/overload-implementations.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/overloaded-functions.test.ts"
  - "packages/front/test/fixtures/overloaded-functions/refused/input.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "packages/front/test/lower-panic.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-369
---

# T-P6-93 — overload implementations read from their own signature

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf132-impl-T-P6-85`. T-P6-85 could not edit `default-params.ts` (held by T-P6-86), spec 005 (T-P6-87) or spec 016 (T-P6-81).

## Goal
The implementation of a module-level overload set may have parameters with default values or binding patterns and an inferred result, as any other function may.

## Why
T-P6-85 lowers an overload set from its implementation but refuses these three forms, `TSL-E230`: `lowerDefaultParameter`, `lowerPatternParameter` and `returnTypeAt` read the function's one call signature, and for an overloaded function the checker answers the overloads' (with ONE overload it would silently be the overload's parameter type). `format` and `parse` of tempo are refused for it (they have other refusals too).

## Read first
- `packages/front/src/lower/module.ts` (`overloadGap`), `packages/front/src/lower/default-params.ts`, `packages/front/src/tsapi.ts`

## Instructions
1. The compiler API has `getSignatureFromDeclaration`: give the adapter a query for the signature a function declaration itself writes, and read the three from it.
2. `overloadGap` then compares the overloads with that signature; an overload may omit a defaulted parameter.
3. State the rule of T-P6-85 where functions are specified (EL-COMP-005) and in the `FunctionDeclaration` row of EL-COMP-016.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/overload-implementations.test.ts packages/translate/test/overload-implementations.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0: the shapes of `format` and `parse`, one overload whose parameter type is not the implementation's, an inferred result an overload does not honour (refused), Node-vs-Lean rows
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Rest parameters, generic sets, overloaded methods.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T06:28Z · wf134-impl-T-P6-93 · claimed → in-progress → blocked
- Did: the types of a function are read from the signature its declaration writes. `CheckerAdapter.signatureOfDeclaration` (`tsapi.ts`, `getSignatureFromDeclaration`); `ownSignature` (`lower/default-params.ts`) serves the default values, the binding patterns, the inferred result (`returnTypeAt`, and `adapters/async.ts` for an async function) and `overloadGap` (`lower/module.ts`), which no longer refuses these three forms and compares the overloads with that signature. A defaulted parameter takes `undefined`, so an overload may omit it.
  - `ownSignature` answers nothing for a constructor, or when the function's own signature is listed beside others (an overload added by a module augmentation): refused as before.
  - An inferred result that reads like the overloads' but is another type is refused with its own advice (annotate the implementation).
  - spec: EL-COMP-005 §2 revision 1.38, EL-COMP-008 revision 1.103, EL-COMP-016 revision 1.26, CCR-EL-369.
- **Blocked on:** `packages/front/test/lower-panic.test.ts`, held on `main` by T-P6-90 (§6 step 3(c)); T-P6-89 held it until 06:13Z. Without it the committed tree fails that file, 6 tests: the new adapter query is not in its lists.
- **Unblocking condition: T-P6-90 `done`.** Then: rebase, §6.3 amendment for that file (no other active task may hold it), these edits, run the file and the §7 gates, hand off:
  1. `QUERIES`: add `signatureOfDeclaration`.
  2. `SWEEP["panic-survivors"]`: add `"signatureOfDeclaration"` after `"callSignatures"`.
  3. `SWEEP["literal-node-text"]` and `SWEEP["adapter-async"]`: remove `"callSignatures"`.
  4. `SWEEP["default-parameter-values"]`: `["parameterType"]` (its other two reads are now the shared lines of `ownSignature`, swept in an earlier target).
- The edits, run in a throwaway detached worktree (removed) on this branch over T-P6-89: `npx vitest run packages/front` → exit 0, 201 files, 9386 passed. One sweep by caller (`PANIC_BY_CALLER=1`) with the two new fixture projects as targets: no violation.
- Acceptance (boxes stay unticked until the final tree):
  - `npx vitest run packages/front/test/overload-implementations.test.ts packages/translate/test/overload-implementations.test.ts packages/front/test/overloaded-functions.test.ts` → passed, inside the runs above and below. Shapes of `format` and `parse` with a list for the options object, one overload whose parameter type is not the implementation's (`singleRequired`, `singleOther`, `singlePattern`), an inferred result an overload does not honour (`inferredLies`, `singleInferred`); every exported function runs in Node beside the emitted Lean
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census. tempo: `TSL-E230` 5 → 4, `TSL-E103` 6 → 7, extracted unchanged. **Neither `format` nor `parse` is extracted**: `parse` moves to `TSL-E103` (`string | ParseOptions` is not a modelled union); `format` stays `TSL-E230` for the function type literal of `partFilter` in each signature (T-P6-98), then `TSL-E103`
  - hand-applied mutants → 17 of 17 killed (Probes)
  - `npx vitest run packages/translate` → exit 0, 217 files, 3380 passed (before the rebase over T-P6-89)
  - `pnpm check` → deferred to §9 step 5
- Gates on the rebased tree: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan --touches-diff T-P6-93`, `check-registries`, `check-links`, `check-ccr`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0; check-steps 10, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 83, 84, 85, 86, 88 → exit 0.
- Baseline-only: yes with the edits above (no failure in the suites run); no without them
- Probes (mutation → a killing test; `overload-implementations.test.ts` unless named): the one listed signature taken for the own one → singleRequired; no call signature admitted → `destructuring-parameters.test.ts` constructor; own signature beside others admitted → augmentation; every set refused → extraction row; own signature listed at all refused → `default-parameter-values.test.ts`; default, pattern, inferred result, async result read from the first listed signature → extraction row (default), augmentation (the other three); inferred or async result of a set refused (the old rule) → tally, later; parameters compared at the name's declared type → singleRequired; set compared with its first overload → extraction row; inferred result not compared → inferredLies; advice never / always → inferredLiteral / `overloaded-functions.test.ts` literalResult; panic not contained → `tsapi.test.ts`
- Regenerated artifacts: generality census (above); goldens, Lean corpus and DRT mutation report unchanged
- Flakes: none
- Deviations: 1. the goal of extracting `format` and `parse` themselves is not reached (above). 2. A union of a string and a record is not modelled, so the fixture's options object is a list of strings. 3. Three rows of T-P6-85's refused fixture (`defaulted`, `pattern`, `unannotated`) are now extracted and moved to the new fixture.
- Open: T-P6-96 (filed, critical-path): on `main`, an overload that a module augmentation adds to a PLAIN annotated function is not judged and its callers are extracted at the overload's result type. T-P6-98 (filed): function types written in each signature.
