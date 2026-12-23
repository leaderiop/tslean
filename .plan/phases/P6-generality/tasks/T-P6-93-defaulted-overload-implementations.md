---
id: T-P6-93
title: "An overload implementation with a defaulted or destructuring parameter, or no result annotation, is lowered: `format` and `parse` of tempo"
phase: P6
lane: front
status: done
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
- [x] `npx vitest run packages/front/test/overload-implementations.test.ts packages/translate/test/overload-implementations.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0: the shapes of `format` and `parse`, one overload whose parameter type is not the implementation's, an inferred result an overload does not honour (refused), Node-vs-Lean rows
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-23T11:19Z · wf136-impl-T-P6-93 · blocked → in-progress → review
- Did: unblocked (T-P6-90 `done`; plan commit 7908155f6 takes the task over and adds `packages/front/test/lower-panic.test.ts` to `touches`), rebased onto `main` (T-P6-90, T-P6-91 and T-P6-94 landed since), and made the four `lower-panic.test.ts` edits the entry above lists. No source change since that entry.
  - Rebase conflicts, all in §8 files: `spec/README.md` (entry renumbered to revision 1.377) and `spec/components/008-tsl-diagnostics.md` (now revision 1.105, the 1.103 of the entry above is T-P6-90's); the generality census was not merged but regenerated on the rebased tree.
- Acceptance:
  - `npx vitest run packages/front/test/overload-implementations.test.ts packages/translate/test/overload-implementations.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0, 70 passed
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census: tempo `TSL-E230` 5 → 4, `TSL-E103` 6 → 7, extracted unchanged
  - hand-applied mutants, all re-applied on the rebased tree → 17 of 17 killed (Probes)
  - `npx vitest run packages/front` → exit 0, 204 files, 9616 passed, on the final tree
  - `pnpm check` → box deferred to §9 step 5. I ran it once under §7 exception (c) (the signature reads of three call sites moved to `ownSignature`, a new import in `adapters/async.ts`): `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, 18104 passed, 3 failed, the known `evaluate-decision.differential` tests
- Gates: `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0, 360 passed. `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-93`, `check-registries`, `check-links`, `check-ccr`, `--check` of `gen-tsir-goldens`, `gen-corpus-lean` and `gen-loop-examples`, `drt-mutation.mjs --check-fresh`, `npx vitest run tests/vitest-projects.test.ts tests/check-plan.test.ts` → exit 0; check-steps 10, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 83, 84, 85, 86, 88 → exit 0
- After the full check the branch was rebased once more, over plan commits only (`7908155f6..206f7e50b`), before the front run above.
- Baseline-only: yes
- Probes (mutation → a killing test; the front `overload-implementations.test.ts` unless named): `ownSignature` answers the first listed signature → `overloaded-declaration.test.ts`; admits no call signature → `destructuring-parameters.test.ts` constructor; admits its own beside others → augmentation; refuses every set → `overloaded-declaration.test.ts`; refuses its own whenever listed → `default-parameter-values.test.ts`; default value read from the first listed signature → extraction row; pattern, inferred result, async result read from it → augmentation (each); inferred result of a set refused → extraction row; async result of a set refused → the async row; parameters compared at the name's type → extraction row; set compared with its first overload, inferred result not compared → `overloaded-declaration.test.ts`; advice never → refused rows; advice always → `overloaded-functions.test.ts`; panic not contained → `tsapi.test.ts`
- Regenerated artifacts: generality census (above); goldens, Lean corpus and DRT mutation report unchanged
- Hubs: none held
- Flakes: none
- Deviations: those of the entry above stand. **`format` and `parse` of tempo are still not extracted**: `parse` waits on `TSL-E103` (`string | ParseOptions`), `format` on `TSL-E230` for the function type literal written in each signature (T-P6-98), then `TSL-E103`; the tests cover their signatures with a list for the options object and a named filter type.
- Open: T-P6-96, T-P6-98 (both filed).

### 2026-12-23T11:58Z · wf136-rev-T-P6-93 · review → review, approved (train)
- Did: PROTOCOL §9 steps 1 to 5 up to the pre-merge gate; no source change by the reviewer. `git diff --name-only main...HEAD` lists no tracker.
- Tree: 0f6b391270b1 (61a4f055f), base `main` 206f7e50b; the rebase was a no-op, `main` had not moved
- Acceptance (re-run):
  - `npx vitest run packages/front/test/overload-implementations.test.ts packages/translate/test/overload-implementations.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0, 70 passed
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - hand-applied mutants → 19 of 19 killed (Probes)
  - `npx vitest run packages/front` → exit 0, 204 files, 9616 passed
  - `pnpm check` → not run; left to the merge train's full gate (§9.1)
- Pre-merge gate: `npx vitest run packages/translate` → exit 0, 219 files, 3387 passed; the train-bounce guards with the whole `packages/tsir` suite and `tests/check-plan.test.ts` → exit 0, 2467 passed; check-steps 10, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 83, 84, 85, 86, 88 → exit 0 each; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-93`, `check-registries`, `check-links`, `check-ccr`, `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `drt-mutation.mjs --check-fresh` → exit 0
- Baseline-only: yes (no failure in the suites run; the full gate is the train's)
- Probes: 19 mutations, 19 killed, 0 survivors, over six front test files.
  - `ownSignature` (6): answers the first listed signature; own beside others admitted; the `length > 1` test dropped; `some` → `every`; a function without call signature admitted; the old one-signature rule.
  - parameter reads (2): the default's and the pattern's read at position 0.
  - `overloadGap` (7): result not compared; compared only when annotated; `this` counted as a parameter; types read at the names; omission not judged; omission judged without the single-overload rule; the two advices swapped.
  - `async.ts` (1): own signature dropped. `tsapi.ts` (2): panic not contained; the query always `undefined`. New test (1): a wrong expected boundary type.
  - Throwaway programs (removed). Still refused: overloaded methods and static methods with defaults, overload sets inside a function body, type predicates, `never` and `any` results, an `any` default, a rest parameter. Extracted, and equal to Node in the real Lean compiler (16 more rows): a `this` parameter before a default, a recursive set, a default reading an earlier default or pattern name, a pattern over a record with an optional field, a narrower overload parameter, an inferred result that is a type predicate under `boolean` overloads. A default-exported set called from another module is extracted.
- Regenerated artifacts: R4, the generality census regenerated on this tree is byte-identical to the committed one; goldens and Lean corpus fresh
- Flakes: none
- Deviations: 1. `format` and `parse` are not extracted: accepted. The three forms the task names no longer refuse them; what refuses them now is another construct (the census shows `TSL-E230` 5 → 4 and `TSL-E103` 6 → 7 for tempo; T-P6-98 is filed for `format`). The TSL-C3 count does not move with this task. 2. Three rows moved from T-P6-85's refused fixture: accepted, the behaviour changed on purpose and each form has rows in the new fixture. 3. The implementer's full check under §7 exception (c): accepted.
- Open: T-P6-96 and T-P6-98 are filed, and T-P6-EXIT waits on both.
- Verdict: approved (train)

train: ready

### 2026-12-23T13:14Z · wf136-train-2 · review → done (merge train, §9.1)
- full gate: train wf136-train-2, `TSL_CHECK_PROFILE=ci pnpm check` → exit 1, vitest the only step not ok (97 others ok): 649 of 651 files, 18159 passed, 4 failed: the 3 known `evaluate-decision.differential` tests and one load flake (below); baseline-only: yes apart from that flake. It skips check-step 68 and the 6 Stryker-starting test files (§14).
- Flakes: `packages/front/test/scale-sweep.test.ts` > "10,000 interfaces, each with an object literal of its record, are extracted in time linear in n": growth 5.05 against a bound of 5. Load (1 minute) at the failure: not recorded; 6.73 at the start of the gate, 11.08 shortly after its end (15-minute average 11.36). Re-run alone once (§11 rule 10): the file passes, 32 of 32, load 11.08 before and 10.47 after. Not the train's: three more measured runs of the case on the stack and on `main` 77181ca32, alternating at load 8.5 to 9.6, give growth 3.49, 3.77, 3.71 and 3.52, 3.72, 3.74; in the failing run the checker pass alone took twice as long (3519 ms against about 1700).
- Train: T-P6-99, then T-P6-93, stacked on `main` 77181ca32; the gate ran on the top of the stack, 40bd53dd6. `main` then moved by plan commits only (T-TRK-47 claim and amendments, to e935491f1); the stack was rebased onto it without conflict, and `check-plan`, `tests/check-plan.test.ts`, `typecheck:packages` and the `--check` of the generators below were re-run on the result → exit 0.
- train wf136-train-2 resolves append-only conflict (`spec/README.md`, `fixtures/README.md`), folded into the spec commit of this branch: every entry kept, CCR-EL-369 moves from revision 1.377 to 1.379, above T-P6-99's CCR-EL-372; the fixture row follows T-P6-99's. `check-registries`, `check-links`, `check-ccr` → exit 0.
- R4 on the top of the stack: `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check` → exit 0; the generality census regenerated there is byte-identical to the committed one, so there is no regeneration commit. `drt-mutation.mjs --check-fresh` → exit 0.
