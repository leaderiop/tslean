---
id: T-P3-09
title: "Normative layer for ADR-EL-012"
phase: P3
lane: front
status: done
owner: wf19-impl-T-P3-09
claimed_at: 2026-12-01T06:12:29Z
size: S
priority: normal
depends_on: [T-P3-07]
human_gate: null
touches:
  - "spec/behaviors/*.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
  - "features/ts_lean_extract.feature"
  - "features/ts_lean_extract.steps.test.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "features/README.md"
kpis: []
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-263
---

# T-P3-09 — Normative layer for ADR-EL-012

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-07](T-P3-07-ownership-corpus.md)
> **Unblocks:** [T-P3-EXIT](T-P3-EXIT-p3-exit.md)

## Goal

ADR-EL-012 have landed BEH-EL behaviour entries, INV-EL invariants naming their enforcing gate, @REQ-EL scenarios where user-visible, and traceability rows. That's the precondition for Accepted (harness CC-P3).

## Why

Review I6: without the normative layer, flipping the ADR violates the repo's change-control rules.

## Read first

- `.harness/20-appendices/templates.md` T-3, T-4, T-5, T-11
- `spec/traceability.md`

## Deliverables

- the entries + scenarios + a CCR row

## Instructions

1. Allocate ids contiguously from the current high-water mark.

## Acceptance criteria

- [x] spec gates exit 0
- [x] each listed ADR has ≥ 1 BEH, ≥ 1 INV and a traceability row
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- The ADR flip (the phase exit)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T06:25Z · wf19-impl-T-P3-09 · in-progress → review
- Did: normative layer for ADR-EL-012, ids contiguous from the high-water marks (EL-BEH-003 → EL-BEH-004, BEH-EL-012 → 013..016, INV-EL-012 → 013..015, BDD-S51 → S52..S56; CCR max 262 → CCR-EL-263 reserved in the claim commit 391da024).
  - New `spec/behaviors/004-tier1-ownership.md` (EL-BEH-004, registered in `spec/behaviors/index.yaml`): BEH-EL-013 (mutation translated only under proven unique ownership: the refusals TSL-E300/E301/E302/E306/E307/E311–E314, an unescaped local rebound by its owner, a parameter-writing function only in backward mode, TSL-E501 otherwise; `readonly` is no evidence), BEH-EL-014 (identity only on primitive operands: TSL-E303/E304), BEH-EL-015 (reflection only over an exact value or a declared `//@ exact` boundary recorded as ASSUMED `a:exact.<fn>.<param>`; realm-6 reliances located; non-record flows TSL-E305), BEH-EL-016 (the six realm assumptions verbatim in every TSIR module and in the report register; TSL-E310/E219/E308 structural refusals; nothing outside the rules silently modelled). The text states what is true today: the lowering's TSL-E313/E314 fire before the passes (the passes are the net under them), and E309/E311/E312 are not produced (the NO_PRODUCER table of `ownership-corpus.test.ts`), each counterexample refused by another code. ADR-EL-012 lists five realm assumptions; the sixth (H-12) is said explicitly.
  - `spec/invariants.md` rev 1.10: INV-EL-013 (no translated mutation observable through another reference), INV-EL-014 (no object identity and no inexact reflection modelled), INV-EL-015 (every extracted module states its realm), each with Source (modules + functions, all checked to exist on the branch), Implication, Enforcement (the vitest phase of `pnpm check`, step 72 for INV-EL-015, the named test files, the BDD scenarios).
  - `spec/traceability.md` rev 1.6: §1 four behavior rows, §2 three invariant rows, §3 the ADR-EL-012 row (INV-EL-013..015), §4 the ownership test files and the extract steps runner, §5 REQ-EL-011's Behavior column. `spec/README.md` rev 1.262: the CCR-EL-263 entry (cited also in EL-BEH-004, EL-INV, EL-RTM, EL-FEAT).
  - Scenarios (test-first: the 5 new scenarios failed with undefined steps before the step definitions existed): REQ-EL-011 `features/ts_lean_extract.feature` BDD-S52..S56, run against the real `ts-lean extract` on temp projects, each holding a spec 007 counterexample next to a declaration the rule admits (so a scenario fails when the refusal disappears AND when it spreads): S52 aliased interior assignment TSL-E314 at line 5 / unaliased local update extracts; S53 captured-counter callback TSL-E302 / a fold extracts; S54 record `===` TSL-E303, record `includes` TSL-E304 / a primitive-field comparison extracts; S55 `Object.keys` of a record parameter TSL-E305 / a field read extracts; S56 `Reflect.get` TSL-E310 / a plain read extracts, and the written `program.tsir.json` carries `a:realm.1..6` (kind `realm`) whose notes equal the verbatim list (hard-coded in the step, not imported from `realm.ts`). `features/README.md` rev 1.5 lists them.
- Acceptance:
  - spec gates: `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `node spec/scripts/check-links.mjs` → exit 0 (218 active links OK); `node spec/scripts/check-ccr.mjs` → exit 0 (258 registered, 258 cited); check-contracts, check-doc-examples, check-dod-table, check-subset-rules → exit 0; `node scripts/check-harness.mjs` → exit 0. The four invariant anchors used by EL-BEH-004 and the EL-COMP-008 `#ownership-block-tsl-e300tsl-e314` anchor checked by a slug script → all resolve (check-links does not check anchors).
  - ADR-EL-012 → BEH-EL-013..016, INV-EL-013..015, `grep -n "ADR-EL-012" spec/traceability.md` → the §3 row naming INV-EL-013, INV-EL-014, INV-EL-015 → met.
  - `pnpm check` exits 0 → deferred to §9 step 5 (PROTOCOL §7 as amended 2026-12-01: no exception (a)/(b) applies; the diff touches spec/, features/ and the task file only).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (576 tasks valid, 2 warnings: the T-P2-16 spec/README.md append-only overlap, and the stale tracker on the branch, by design). No generator output can change (no TSIR, Lean, digest or source input changed). Affected vitest: `npx vitest run features/ts_lean_extract.steps.test.ts tests/check-plan.test.ts packages/front/test/ownership-realm.test.ts` → 3 files, 224 passed. The feature step files are not in `typecheck:packages`: `tsc` over `features/ts_lean_extract.steps.test.ts` with the base config reports one error only, pre-existing and in an unchanged file (`features/step-definitions/SharedWorld.ts(19,36)`: `Accounts` not exported by `fixtures/apps/payment-service.ts`); none in the changed files.
- Pre-review gate: no `packages/<pkg>/` file changed (no package suite due). Check-steps whose input the diff changes: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → ok; `--step 11-dod-table` → ok. None of 71–76 (no refusal code, TSIR, translator or Lean input changed). The gherkin project file run above is the whole runner of the touched feature.
- Implementer mutations (each source mutation reverted with `git checkout`; `npx vitest run features/ts_lean_extract.steps.test.ts`):
  - `refuseInteriorAssignment` returns undefined (TSL-E314 off) → BDD-S52 fails (1 failed | 8 passed).
  - TSL-E303 guard off (`lower/expr.ts`) → BDD-S54 fails. TSL-E303 on every `===` (spread to primitives) → BDD-S54 fails (summary: `sameId` refused).
  - `identityKeyViolations` dropped from `ownershipFindings` (TSL-E304 off) → BDD-S54 fails.
  - exactness findings dropped from `ownershipFindings` (TSL-E305 off) → BDD-S55 fails.
  - realm-operation TSL-E310 guard off (`lower/expr.ts`) → BDD-S56 fails. Sixth note removed from `REALM_ASSUMPTIONS` → BDD-S56 fails.
  - TSL-E302: the `lateCapturedWrite` guard alone off → survives; with the `assignedIdentifiers` guard also off → survives; with the `foreignWrite` guard also off → BDD-S53 fails (`2 extracted, 0 refused`). The three are redundant producers of the same refusal (each alone refuses the counter callback, at line 3); the scenario asserts the behavior, so a single-guard survivor is equivalent on this input, and the triple mutation shows the scenario kills the loss of the rule.
  - Spec gates: the EL-BEH-004 registry entry removed → check-registries exit 1 (orphan document); CCR-EL-263 → CCR-EL-299 in the three non-README docs → check-ccr exit 1.
- Deviations (for the reviewer):
  1. Touches amended (PROTOCOL §6.3), in commit e09fea22: `features/ts_lean_extract.feature`, `features/ts_lean_extract.steps.test.ts`, `features/step-definitions/ExtractSteps.ts`, `features/README.md`. Reason: the Goal and Deliverables require "@REQ-EL scenarios where user-visible", and the ownership refusals are user-visible through `ts-lean extract`. §3.4 check before the amendment: no claimed/in-progress/review task touches any `features/` path (the active set: T-P0-69, T-P2-16, T-P2-26, T-P2-52, T-P6-28); no open task lists these files. The scenarios reuse REQ-EL-011 (the extract CLI contract) instead of a new REQ id, and need no fixture, Lean or vitest-config change (the gherkin runner already exists; no new test file, so no SPAWNING_TESTS classification). This takes option (a) of the T-PS-09 review precedent rather than filing a follow-up, so T-P3-EXIT gets its scenarios without a new edge.
  2. Filed T-P0-72 (plan commit fb05a69b on main, under the lock, trap-released; `--check-trackers` → exit 0): the probe for the admitted half of R-Exact found that `ts-lean extract` crashes (uncaught `SchemaError … externals[0].params[0].model`, `lib:__type`) on `Object.keys` over a declared record, including the committed positive fixture `fixtures/ownership/positive/r-exact-literal.ts` (`ts-lean extract --project fixtures/ownership/tsconfig.json` crashes). Pre-existing, outside touches; BDD-S55 therefore asserts only the refusal half, and EL-BEH-004 names T-P0-72. Not added to T-P3-EXIT's `depends_on` (a CLI crash on an admitted form, not a missing normative piece); the reviewer may judge otherwise.
  3. The `.plan` task file's static header line still reads `todo` (like the other `.plan` tasks; the front matter is the source of truth).
- Tree: db311121 before this handoff commit; base fb05a69b (main, the filing commit).
- Regenerated artifacts: none touched.
- Load: `cat /proc/loadavg` → 9.71 12.19 18.29.
- Open: none. Next: T-P3-EXIT can flip ADR-EL-012 to Accepted (the CC-P3 precondition is met by this layer); T-P0-72 is eligible.

### 2026-12-01T07:35Z · wf19-rev-T-P3-09 · review → in-progress (changes requested)
- Reviewed head 49c3af09 (base fb05a69b; main at 5f24b53a) from the task worktree, PROTOCOL §9 steps 1–4; step 5 not run (outcome is not approve).
- Step 1: diff is inside `touches` (10 files incl. the §6.3 amendment); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviation 1 (features/ touches) accepted: no claimed/in-progress/review task touches `features/` (active: T-P2-16, T-P0-69, T-P2-26, T-P6-28, T-TRK-40). Deviation 2 reproduced: `pnpm ts-lean extract --project fixtures/ownership/tsconfig.json` → uncaught `SchemaError: Expected <Declaration>`, exit 1; T-P0-72 filing is right; leaving it off T-P3-EXIT's depends_on is acceptable (the EXIT reviewer may revisit). Deviation 3 not re-checked (unchanged file).
- Step 2 (re-run): check-registries → 0 (5 OK); check-links → 0 (218); check-ccr → 0 (258/258); check-contracts, check-doc-examples, check-dod-table, check-subset-rules, check-ir-doc, check-source-maps → 0; `node scripts/check-harness.mjs` → 0; `node scripts/check-plan.mjs` → 0 (576 valid, 2 warnings); `npx vitest run features/ts_lean_extract.steps.test.ts` → 9 passed. Anchors of EL-BEH-004 (three INV slugs, EL-COMP-008 ownership block, DoD merge gate) resolve. ADR-EL-012 has BEH-EL-013..016, INV-EL-013..015 and the §3 row.
- Step 3 (reviewer mutations, each reverted; runner `features/ts_lean_extract.steps.test.ts`):
  - M1 T-P0-48 re-admission off (`findInteriorAssignments` ignores `admitted`) → BDD-S52 fails (refusal spreads to `local`). killed
  - M2 `isPrimitiveIdentityType` true for `ref` → BDD-S54 fails (`4 declarations, 3 extracted, 0 refused`). killed
  - M3 realm notes 1/2 swapped in `REALM_ASSUMPTIONS` → BDD-S56 fails (order). killed
  - M4 `reflectiveReads` returns [] (exact.ts) → BDD-S55 fails. killed
  - M5 `Reflect#get` removed from `REFUSED_REALM_ROWS` → BDD-S56 fails. killed
  - M6b `realmAssumptions(span)` not pushed in `extract.ts:184` → BDD-S56 fails. killed
  - M7 (test) S53 expected line 3 → 4 → fails. killed
  - M6 `attachRealmAssumptions` made a no-op → SURVIVES (9 passed): the function has no production caller (`grep -rn attachRealmAssumptions packages/*/src` → only its definition; extraction uses `realmAssumptions` in `packages/front/src/extract.ts:184`).
  - M8 `scanCaptureMutations` returns [] → SURVIVES the BDD runner AND `ownership-corpus.test.ts capture-read.test.ts block-lambda.test.ts` (141 passed): it has no production caller (only `packages/front/test/ownership-realm.test.ts`); the TSL-E302 producers are in `packages/front/src/lower/expr.ts` (`lateCapturedWrite` at ~1871, `assignedIdentifiers` at ~1896, `foreignWrite` at ~1907/1956).
- Step 4 (cheap gates): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; diff stat 10 files.
- Load: 12.16 10.99 16.23.
- Findings (fix, then re-request review):
  - [ ] F1 `spec/invariants.md` INV-EL-013 **Source** names `packages/front/src/ownership/captures.ts` (`scanCaptureMutations`, `lateCapturedWrite`: `TSL-E302`) as "the lowering's refusals". `scanCaptureMutations` is not called by any production source (M8: emptying it changes no extraction result). Cite the real producer: `packages/front/src/lower/expr.ts` (the capture checks of the lambda lowering: `lateCapturedWrite`, `assignedIdentifiers`, `foreignWrite`) and keep `captures.ts` only for `lateCapturedWrite`/`assignedIdentifiers`. Mirror the fix in `spec/traceability.md` §1 BEH-EL-013 row (add `packages/front/src/lower/expr.ts`), and in the handoff drop "all checked to exist" as evidence of enforcement.
  - [ ] F2 `spec/invariants.md` INV-EL-015 **Source** names `attachRealmAssumptions` as a producer; it has no production caller (M6 survives). Cite `packages/front/src/extract.ts` (`realmAssumptions(span)` pushed into every module's assumptions) with `REALM_ASSUMPTIONS`/`realmAssumptions` from `realm.ts`; add `packages/front/src/extract.ts` to the §1 BEH-EL-016 traceability row. (The stale `realm.ts` docstring "T-P3-08 wires the call" is outside touches: leave it, or note it for a follow-up.)
  - [ ] F3 after F1/F2, re-run the spec gates (check-registries, check-links, check-ccr) and record them; the CCR-EL-263 entries need no new number (same task), but extend the invariants/traceability change-history text only if it names the corrected sources.
- Verdict: changes requested. baseline-only: n/a (no full check run).

### 2026-12-01T07:55Z · wf19-impl-T-P3-09 · in-progress → review
- Did (review findings of 2026-12-01T07:35Z):
  - F1: `spec/invariants.md` INV-EL-013 **Source** now cites `packages/front/src/lower/expr.ts` as the `TSL-E302` producer (the capture checks of the lambda lowering: `lateCapturedWrite` and `assignedIdentifiers` imported from `ownership/captures.ts`, then `foreignWrite` over the lowered body); `scanCaptureMutations` (no production caller) is no longer cited. `spec/traceability.md` §1 BEH-EL-013 row gains `packages/front/src/lower/expr.ts` (`TSL-E302`: `lateCapturedWrite`, `assignedIdentifiers`, `foreignWrite`). `grep -rln` over `packages/*/src` of every other function cited in INV-EL-013..015 → each has a production caller outside its own module (checked: realmOperationRefusal, accessorRefusal, refuseImplicitToString, crossAwaitStateRefusal, analyzeLocalMutation, analyzeParamOwnership, isPrimitiveIdentityType, checkIdentityEquality, checkIdentityKey, identityKeyViolations, analyzeExactness, nonRecordFlow, missingOnWidening, collectExactBoundaries, ownershipFindings). The earlier "all checked to exist" is withdrawn as evidence of enforcement; enforcement evidence is the mutation list.
  - F2: INV-EL-015 **Source** now cites `packages/front/src/extract.ts` (`extractProgram` pushes `realmAssumptions(span)` into every module's assumptions) with `REALM_ASSUMPTIONS`/`realmAssumptions` from `realm.ts`; `attachRealmAssumptions` (no production caller) is no longer cited. §1 BEH-EL-016 row gains `packages/front/src/extract.ts`. The stale `realm.ts` docstring and the pre-existing `scanCaptureMutations` mentions in `spec/components/007-ownership-tier1.md` §512 and `008-tsl-diagnostics.md` change history are outside touches: left as is (candidate follow-up).
  - F3: change-history texts of invariants rev 1.10 and traceability rev 1.6 do not name the corrected sources → unchanged; CCR-EL-263 unchanged.
- Gates: `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `check-links.mjs` → exit 0 (218 active links OK); `check-ccr.mjs` → exit 0 (258 registered, 258 cited); check-contracts, check-doc-examples, check-dod-table, check-subset-rules → exit 0; `node scripts/check-harness.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (576 valid, the same 2 warnings); `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → ok, `--step 11-dod-table` → ok; `npx vitest run features/ts_lean_extract.steps.test.ts` → 9 passed. No package file changed (no package suite due); none of 71–76 affected.
- Mutations backing the corrected citations: M6b (`extract.ts:184` `pushAll(assumptions, realmAssumptions(span))` commented out) → BDD-S56 fails (1 failed | 8 passed), reverted; the `lower/expr.ts` triple (`lateCapturedWrite`, `assignedIdentifiers`, `foreignWrite` guards off) → BDD-S53 fails (recorded in the 06:25Z entry).
- `pnpm check` exits 0 → deferred to §9 step 5.
- Load: 11.61 11.09 15.72.
- Open: none.

### 2026-12-01T08:45Z · wf19-rev-T-P3-09 · review → done (approved, solo)
- Re-review of head 4dc3896c (fix of F1–F3), PROTOCOL §9 steps 1–5; solo step 5 (wave 19 prompt does not name the merge train, §9.1 transition).
- Step 1: fix diff 49c3af09..4dc3896c touches only `spec/invariants.md` (INV-EL-013, INV-EL-015 Source) and `spec/traceability.md` (§1 BEH-EL-013/016 rows); whole diff inside `touches` (10 files); tracker diff vs main empty. Citations verified in source: `lower/expr.ts:24` imports `lateCapturedWrite`/`assignedIdentifiers` from `ownership/captures.ts`, TSL-E302 refusals at 1882/1901/1912 (`foreignWrite` at 1907); `extract.ts:184` pushes `realmAssumptions(span)`. `scanCaptureMutations`/`attachRealmAssumptions` no longer appear in the diff. Every other function cited in INV-EL-013..015 found in `packages/*/src` (`identityKeyViolations` only in `integrate.ts`, used by `ownershipFindings`; live per the implementer's mutation, not re-run). The left-alone mentions in spec/components/007, 008 and the `realm.ts` docstring are outside touches: accepted as a follow-up note.
  - [x] F1 fixed · [x] F2 fixed · [x] F3 gates re-run (below)
- Step 2: check-registries 0, check-links 0 (218), check-ccr 0 (258/258), check-contracts/doc-examples/dod-table/subset-rules 0, check-harness 0, check-plan 0; `npx vitest run features/ts_lean_extract.steps.test.ts` → 9 passed. ADR-EL-012 §3 row → INV-EL-013..015.
- Step 3 (reviewer mutations, each reverted):
  - P1 `lower/expr.ts:1878` late-capture refusal off (`if (false && …)`) → `packages/front/test/capture-read.test.ts` 4 failed. killed (the cited E302 producer is live)
  - P2 `extract.ts:184` `realmAssumptions(span).slice(0, 5)` → BDD-S56 fails (1 failed | 8 passed). killed
  - P3 (test) `ExtractSteps.ts:295` realm filter `^a:realmX` → BDD-S56 fails. killed
  - survivors: none.
- Step 4: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok.
- Step 5: rebased onto main 5f24b53a; R4: no regenerated artifact listed. `pnpm check` (detached, worktree) → exit 0, `run-check: all steps passed` (drt divergences 0). baseline-only: yes (no failures at all). Main then moved by plan-only commits (af67086e: PROTOCOL, task files, trackers; no spec/, features/ or package file): rebased again onto af67086e, re-ran `node scripts/check-plan.mjs` → 0 (580 valid, 7 overlap/stale warnings, none an error), check-ccr → 0, `--step 10-plan-lint` → ok.
- Load: 11.12 11.06 15.28 at start of the check; 30.64 27.88 21.87 at its end.
- Verdict: approved; status done.
