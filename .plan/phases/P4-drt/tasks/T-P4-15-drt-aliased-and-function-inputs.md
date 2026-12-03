---
id: T-P4-15
title: "DRT generators: shared-reference inputs and function-typed inputs, as ADR-EL-014 promises (or amend the ADR)"
phase: P4
lane: drt
status: done
owner: wf39-impl-T-P4-15
claimed_at: 2026-12-03T14:14:30Z
size: M
priority: normal
depends_on: [T-P4-09]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/decisions/014-differential-random-testing-gate.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-284
---

# T-P4-15 — DRT generators: shared-reference inputs and function-typed inputs, as ADR-EL-014 promises (or amend the ADR)

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-09](T-P4-09-p409-normative.md)
> **Unblocks:** [T-P4-EXIT](T-P4-EXIT-p4-exit.md)

## Goal

Before ADR-EL-014 is accepted, the DRT gate does what the ADR says about its generators, or the ADR says what the gate does: (1) "heap-graph generators include shared references to exercise ownership refusals", and (2) "function-typed inputs use tabulated finite functions".

## Why

Found by T-P4-09 (the normative layer, BEH-EL-021 in `spec/behaviors/006-p4-drt.md`), with evidence on main at 17e9d0e8:

- `heapShapedFor` (`packages/drt/src/arbitrary.ts`, the aliasing generator) has no caller outside `packages/drt/test/arbitrary.test.ts` (`grep -rn heapShapedFor packages --include=*.ts`): no input of `ts-lean drt` ever holds two references to one object, so a translated function whose result depends on argument aliasing is never exercised with aliased arguments by the gate.
- A function type has no `tsl-value/0` form (`FORM_REFUSALS.fn`, `packages/tsir/src/value.ts`; EL-COMP-009 §7.3): a declaration with a function-typed parameter is refused by its oracle entry and its generator, and listed as not run. No committed corpus declaration has one today (`.reports/tsl/drt/pr.json` `notRun`: only the 16 non-exported declarations), so the gap is latent.

PROTOCOL §13: an ADR is accepted only when the code obeys it. The phase exit cannot flip ADR-EL-014 while the ADR states two generator properties the gate does not have.

## Read first

- `spec/decisions/014-differential-random-testing-gate.md` (Decision, second paragraph)
- `spec/behaviors/006-p4-drt.md` BEH-EL-021 (the stated gap)
- `spec/components/009-drt-encoding.md` §5 (shared references), §7.3 (codecs and what has no form), §8.7 (generator power)
- `spec/components/007-ownership-tier1.md` (line 34: the refusals the heap-graph generators are to exercise)
- `packages/drt/src/arbitrary.ts` (`argumentsArbitrary`, `heapShapedFor`)

## Deliverables

Either, per property:

- the generator: aliased inputs drawn in the gate (the TS side sends a `{shared}` envelope, the oracle decodes it, EL-COMP-009 §5), and/or function-typed parameters drawn as tabulated finite functions with a `tsl-value/0` form and an oracle codec; with tests, the re-pinned `.reports/tsl/drt/pr.json` (EL-COMP-009 §8.6) and the spec 009 revision; or
- an ADR-EL-014 amendment (change control, CCR) that drops or narrows the property, with the reason, and BEH-EL-021's gap paragraph rewritten to match.

## Instructions

1. Decide per property, with evidence (e.g. whether any corpus declaration can observe aliasing of its arguments after Tier-1 ownership refusals; whether any target project exports a function-typed parameter).
2. If generating: test-first at `argumentsArbitrary` / `runDrt`; a seeded aliasing defect (or a function-input defect) behind a mutating proxy must fail the gate (`packages/cli/test/drt-gate.test.ts` pattern).
3. If amending: the amendment goes through a CCR row in `spec/README.md` and the ADR's own change line; the ADR status stays Proposed (the flip is T-P4-EXIT's).

## Acceptance criteria

- [x] each of the two ADR-EL-014 generator properties is either true of the gate (test named) or no longer stated by the ADR (CCR named)
- [x] BEH-EL-021 states no gap the ADR still promises — `grep -n "heapShapedFor\|function-typed" spec/behaviors/006-p4-drt.md spec/decisions/014-differential-random-testing-gate.md`
- [x] spec gates exit 0 (`node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Generator changes move every declaration's inputs: re-pin `.reports/tsl/drt/pr.json` in the same change and state each outside-count rise (EL-COMP-009 §8.6).

## Out of scope

- The ADR flip (T-P4-EXIT).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03T15:30Z · wf39-impl-T-P4-15 · in-progress → review
- Did: decided both properties by **ADR amendment** (CCR-EL-284, reserved in the claim commit 1514cfe9), with evidence; no generator added.
  - Evidence (on main 3d34687f): 0 of the 117 functions of the committed corpus TSIR (`fixtures/golden/tsir/*.json`) have a non-empty `effects.mutatesParams` or a parameter whose type contains `{k: "fn"}`; `ts-lean extract --out` on the three scored generality libraries (std-semver, tempo, zod; scratch under `.tmp/gx/`, not committed) extracts 9 functions, 0 with either. EL-COMP-007 §13: the front end refuses every in-place parameter write (TSL-E313/E314, E300/E301/E307), §5 refuses identity on non-primitives (TSL-E303/E304), and a backward function's written parameter is uniquely owned by its caller precondition (R-UniqueParam), so an aliased argument is unobservable for every runnable declaration or outside its contract; the refusals are static (a refused declaration is never run). Function-typed inputs would need a value form, a Lean codec and an out-of-table call semantics across `@ts-lean/tsir`, the translator and `lean/TsLean/Oracle.lean` (far outside touches) for zero declarations.
  - `spec/decisions/014-differential-random-testing-gate.md`: the two generator sentences replaced (inputs are trees; a function-typed declaration is not run and listed; both are report blind spots), "including aliasing" dropped from Consequences, an Amendment section keeps the former text and the reasons; Change line names CCR-EL-284; status stays Proposed.
  - `spec/components/009-drt-encoding.md` rev 1.15 (§5 note, §8.6 blind spots, §8.7 "Trees, and no function values" bullet); `spec/behaviors/006-p4-drt.md` rev 1.1 (BEH-EL-021 gap paragraph rewritten to the amended contract; requirement 4 adds "each case SHALL be a tree"); `spec/components/007-ownership-tier1.md` rev 1.17 (the introduction no longer says DRT heap-graph generators exercise every refusal); `spec/README.md` rev 1.283 (CCR-EL-284 entry).
  - Code: `packages/drt/src/run.ts` `BLIND_SPOTS` gains "argument aliasing: …" and "function-typed parameters: …"; `packages/drt/src/arbitrary.ts` deletes the uncalled `heapShapedFor` and documents the tree invariant on `arbitraryFor`/`argumentsArbitrary`. Tests: `packages/drt/test/arbitrary.test.ts` "inputs are trees (…CCR-EL-284…)" (600 seeded cases over arrays/maps/tuples of records and unions, two recursive types at the depth bound; asserts no object is reachable twice and that ties do produce equal-but-distinct structures) replaces the heap-shaped test; `packages/drt/test/run.test.ts` the existing T-VAL-06 not-run test (fn parameter `quarter` → `no oracle: a function value cannot cross the oracle boundary`) also asserts both blind spots.
  - `.reports/tsl/drt/pr.json` re-pinned by regeneration (`node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --pin .reports/tsl/drt/pr.json --out .tmp/drtpr`, then copied): differs from main in `blindSpots` only (key-by-key compare); no outside count changes (0 rises); a second run is byte-identical (`cmp` → identical).
- Acceptance:
  - property 1 (shared references): no longer stated by the ADR, CCR-EL-284; the amended statement is tested by `npx vitest run packages/drt/test/arbitrary.test.ts -t "inputs are trees"` → exit 0, 1 passed. Property 2 (function-typed): no longer stated, CCR-EL-284; the amended statement is tested by `packages/drt/test/run.test.ts` "a declaration whose parameter has no form is not run … (CCR-EL-284)" → exit 0, 1 passed.
  - `grep -n "heapShapedFor\|function-typed" spec/behaviors/006-p4-drt.md spec/decisions/014-differential-random-testing-gate.md` → no `heapShapedFor`; `function-typed` only in the amended contract (BEH line 72, ADR lines 15/38) and the two Change History rows; no gap stated.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries OK; 261 active links OK; 279 registered, 279 cited). Also check-contracts, check-doc-examples, check-dod-table, check-ir-doc, check-source-maps, check-subset-rules, `node scripts/check-harness.mjs` → exit 0.
  - `pnpm check` exits 0: deferred to §9 step 5 (§7 amended; no exception (a)/(b): no scripts/**, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config change).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (643 tasks valid; warnings: stale .plan tracker on the branch by design, and the append-only spec/README.md overlaps with T-P0-61/T-P6-33). No generator with a `--check` form changes (no TSIR, Lean corpus, digest or census input touched).
  - Pre-review gate: `npx vitest run packages/drt` → exit 0, 13 files, 378 passed. Check-step 80-drt-pr via the module one-liner → exit 0 (PASS, 20803 cases, 107 held, 0 rises, 0 stale). Affected outside the package: `npx vitest run packages/front/test/ownership-corpus.test.ts packages/front/test/ownership-realm.test.ts packages/cli/test/drt-post-state.test.ts packages/cli/test/drt-gate.test.ts` → exit 0, 4 files, 190 passed (the two front tests read spec 007).
- Tree: see `git rev-parse HEAD^{tree}` of the status commit; base main 1514cfe9 (the claim on 3d34687f).
- Baseline-only: n/a (no full check by the implementer, §7).
- Probes (implementer mutations, §7): tie copies by reference (`structuredClone(v)` → `v` in `correlate`) → killed by "inputs are trees"; depth-bound empty array shared (`emptyArray` returns one array) → killed by "inputs are trees" (it survived the first version of the test; the recursive `Tree` declaration was added to reach it); drop the "argument aliasing" blind spot → killed by run.test "(CCR-EL-284)"; drop the "function-typed parameters" blind spot → killed by the same. Survivors: none.
- Regenerated artifacts: none of the D-11 class; `.reports/tsl/drt/pr.json` (outside the class, in touches) re-pinned, blind spots only.
- Flakes: none (load 10–15 during the runs).
- Evidence: commits aab12075, 6264d5d5, cc0dd84c, the pr.json re-pin commit; scan script and generality extraction kept in scratch only.
- Deviations:
  1. §6.3 scope amendment (6264d5d5): `spec/components/007-ownership-tier1.md` added to touches; its introduction said the DRT heap-graph generators "exercise every refusal", which the amended ADR withdraws. No claimed/in-progress/review task touches it (checked before the edit).
  2. `heapShapedFor` deleted rather than left unused: the promise it stood for is withdrawn, it had no caller, and its only test is replaced by the tree test.
  3. `packages/cli/test/drt-gate.test.ts` listed in touches is unchanged (it was for the generator option).
- Open: the amendment narrows a Proposed ADR through the change-control path the task offers (no human gate); T-P4-EXIT flips the ADR in its amended form and may surface the amendment to the owner if it judges ADR edits need sign-off (cf. ADR-EL-010's CCR-EL-159). A function-value form is left for the first declaration that needs one (stated in EL-COMP-009 §8.7; such a declaration is visible under `notRun`).
- Next: reviewer: the diff touches `packages/drt/**`, so §9's DRT-mutation sampling exception applies (full `node scripts/drt-mutation.mjs` if the reviewer treats it as an acceptance command; it is not one here, and the generated inputs are unchanged, as the byte-identical pr.json counts show).

### 2026-12-03T14:33Z · wf39-rev-T-P4-15 · review → review (approved (train))
- Did: reviewed per PROTOCOL §9 steps 1–5 (train mode, §9.1). Diff matches the Deliverables' amendment option for both properties; Out of scope respected (ADR status stays Proposed); tracker diff vs main empty; all 11 changed files inside touches (spec 007 via the §6.3 amendment). Rebased onto main e60fee8b (one plan-only commit: T-P2-116 task file + .plan tracker; no code).
- Evidence reproduced independently: 51 corpus TSIR goldens, 117 functions, 0 with non-empty `effects.mutatesParams`, 0 with a `{k:"fn"}` anywhere in params (6 fn types exist inside type decls, but no runnable parameter reaches one: pr.json `notRun` holds only the 16 not-exported declarations). EL-COMP-008 TSL-E313/E314 rows confirm parameter writes (`xs.push` / `b.n = 5` on a parameter) are refused at lowering; EL-COMP-007 §4/§13 confirm backward functions need R-UniqueParam at every call site. The ADR's reasoning holds. Generality extraction (9 functions) not re-run (scratch-only evidence; the corpus result alone suffices for the amendment).
- Acceptance:
  - property 1/2 test-or-CCR: CCR-EL-284 named in ADR Change line + Amendment; `npx vitest run packages/drt` → exit 0, 13 files, 378 passed (includes "inputs are trees" and the run.test "(CCR-EL-284)" test), before and after rebase.
  - `grep -n "heapShapedFor\|function-typed" spec/behaviors/006-p4-drt.md spec/decisions/014-differential-random-testing-gate.md` → no heapShapedFor; function-typed only in the amended contract, the Amendment quote and Change History; no gap stated. `grep -rn heapShapedFor packages scripts spec` → only the CCR narratives.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries; 261 links; 279 registered, 279 cited), on the rebased tree.
  - `pnpm check` exits 0: left to the merge train (§9.1 step 3/4), not run by the reviewer.
- Pre-merge gate (rebased tree): `npx vitest run packages/drt` → 378/378; `npx vitest run packages/front/test/ownership-corpus.test.ts packages/front/test/ownership-realm.test.ts packages/cli/test/drt-gate.test.ts packages/cli/test/drt-post-state.test.ts` → 4 files, 190 passed; check-step 80-drt-pr (module one-liner) → exit 0, PASS seed 1592606800, 20803 cases, 107 held, 0 rises, 0 stale, pr.json unchanged.
- Cheap gates (rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (644 valid, 4 warnings: stale tracker on branch by design, append-only spec/README.md overlaps); `node scripts/check-harness.mjs` → 0.
- Tree: 226963e80cdfc192c181190710465e5d007f96c1 (before this entry); base main e60fee8b.
- Baseline-only: n/a (no full run by the reviewer; train mode).
- Probes (reviewer, independent): P1 map values share the first entry's object → killed (arbitrary.test.ts:223, "inputs are trees"); P2 equal tuple elements aliased → killed; P3 equal parameters 1 and 2 aliased after `correlate` → killed; P4 duplicate "argument aliasing" blind spot → killed (run.test "(CCR-EL-284)", toHaveLength(1)); T1 test mutation: `sharedObjects` skips Map traversal, with P1 applied → test passes (Map branch is load-bearing). Survivors: none (T1 is the expected survivor of a weakened test).
- Regenerated artifacts: no D-11 artifact listed; R4 n/a. `.reports/tsl/drt/pr.json` regenerated by the reviewer (`node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --pin .reports/tsl/drt/pr.json --out .tmp/rvdrt`) → byte-identical to the committed file; key-by-key vs main differs in `blindSpots` only.
- Flakes: none (load 10.20 13.34 14.28).
- Deviations: 1 accepted (spec 007 intro claimed generators exercise every refusal; no active task touches it, no V9 warning). 2 accepted (heapShapedFor had no caller; typecheck green after removal; replaced by the tree test). 3 accepted (drt-gate.test.ts was for the generator option). 4 accepted (the task offers the CCR amendment path; flip stays T-P4-EXIT's). 5 accepted: the §9 DRT-mutation exception applies only when the full drt-mutation run is an acceptance command; it is not here, and generated inputs are unchanged (pr.json counts identical, only comments and an uncalled function changed in arbitrary.ts).
- Open: protocol note: PROTOCOL §14 now says 16 agents (amended 2026-12-03) while the wave prompt says 8; the prompt is stricter, no effect on this review.
- Next: merge train boards this branch; its full gate ticks the `pnpm check` line.
train: ready

### 2026-12-03T15:20Z · wf39-train-2 · review → done
- full gate: train wf39-train-2, `pnpm check` exit 0 (run-check: all steps passed, 95 steps; vitest 437/438 files, 14771 passed, 3 failed = the 3 baseline KNOWN-FAILURE `evaluate-decision.differential` tests, baseline-only: yes) on stack top 838682e4 (T-P2-83 then T-P4-15 on main 09dfa5be); load during the gate 5.3-17.1 (1-min peak ~35 in step 68, no failure).
- Main did not move during the gate (09dfa5be before and after). R4: no D-11 regenerated artifact listed by either carried task; N/A.
