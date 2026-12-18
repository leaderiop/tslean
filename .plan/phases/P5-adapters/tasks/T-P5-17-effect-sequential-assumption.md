---
id: T-P5-17
title: "Record the Effect adapter's sequential-only assumption (EL-COMP-011 §7) on every extracted Effect computation"
phase: P5
lane: adapters
status: done
owner: wf112-impl-T-P5-17
claimed_at: 2026-12-18T10:45:13Z
size: S
priority: normal
depends_on: [T-P5-08, T-P6-72]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/t-p5-17-effect-sequential-assumption.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "spec/components/011-effect-adapter.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/README.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "tests/t-p5-08-adapter-boundary.test.ts"
kpis: []
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-341
---

# T-P5-17 — Record the Effect adapter's sequential-only assumption (EL-COMP-011 §7) on every extracted Effect computation

> **Status:** `todo` · **Size:** S · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-08](T-P5-08-p508-normative.md), [T-P6-72](../../P6-generality/tasks/T-P6-72-port-operation-contract.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

Every extracted declaration that builds or returns an Effect computation carries one located assumption whose note is the sequential-only statement of EL-COMP-011 §7, verbatim, so every report of a module using the Effect adapter states it, through the same assumption register the Promise/async adapter uses for `a:realm.4.<name>` (EL-COMP-011 §11).

## Why

EL-COMP-011 §7: "Every report of a module using this adapter states, verbatim: sequential semantics only: no fibers, no concurrency, no `Scope`/resource lifetimes, no `Stream`s — a verified function runs its `EffM` to completion on one logical thread." ADR-EL-016: the adapter reports through "the same … reporting mechanisms used by other libraries". In the new pipeline no source emits the statement (found by T-P5-08, 2026-12-17: `grep -rn 'sequential semantics only' packages/*/src` → nothing); the async adapter's equivalent is `asyncAssumptions` (`packages/front/src/adapters/async.ts`, called from `packages/front/src/extract.ts`). BEH-EL-027 (EL-BEH-007) states the gap and names this task.

## Read first

- `spec/components/011-effect-adapter.md` §7, §11 (*Assumption*)
- `spec/behaviors/007-p5-library-adapters.md` BEH-EL-027
- `packages/front/src/adapters/async.ts` (`asyncAssumptions`, `ASYNC_ASSUMPTION_PREFIX`), `packages/front/src/extract.ts`

## Deliverables

- the assumption (id prefix and kind chosen to fit EL-COMP-005's assumption kinds; one per extracted Effect declaration, located at it), emitted by the Effect adapter and collected in `extract.ts` beside `asyncAssumptions`;
- tests in `packages/front/test/t-p5-16*.test.ts`: a gen block, a row constant and a function returning an Effect each carry it verbatim; a module without Effect carries none;
- the regenerated TSIR goldens, Lean corpus and report digest (the assumption register changes: every new register entry listed in the handoff, R3);
- EL-COMP-011 §7 names the assumption; BEH-EL-027's gap sentence becomes the enforced statement; a CCR row.

## Instructions

1. Reuse the async adapter's shape; do not add a TSIR kind unless EL-COMP-005's assumption kinds cannot carry it (then it is a schema change, PROTOCOL §7 exception (a)).

## Acceptance criteria

- [x] `npx vitest run packages/front/test/t-p5-17-effect-sequential-assumption.test.ts` → exit 0 (the test glob was narrowed at claim, cf9043401)
- [x] regenerated artifacts: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` (step 72), `node --experimental-strip-types scripts/gen-corpus-lean.mjs` (steps 74, 77), the digest (`packages/cli/test/verify.test.ts`); claims-part changes listed in the handoff (R3)
- [x] spec gates exit 0 (`node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- T-P6-72 records the Layer binding's ASSUMED port contract at the port operation call site in the same adapter file; rebase onto it, do not duplicate its assumption.

## Out of scope

- Modelling fibers, concurrency, `Scope` or `Stream` (P8+).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-18T12:20Z · wf112-impl-T-P5-17 · in-progress → review
- Did: claimed fresh (cf9043401; the orchestrator called it a change request, but the task was `todo` with no branch and no handoff, so there were no reviewer findings to fix; CCR-EL-341 reserved; the test glob `t-p5-16*` (a filing-number slip) narrowed to `packages/front/test/t-p5-17-effect-sequential-assumption.test.ts`). `packages/front/src/adapters/effect.ts`: `EFFECT_SEQUENTIAL_PREFIX` (`a:effect.sequential.`), `EFFECT_SEQUENTIAL_NOTE` (EL-COMP-011 §7 verbatim) and `effectAssumptions(module)`: one located assumption, kind `realm` (an existing EL-COMP-005 §7 kind, no schema change, as the async adapter's `a:realm.4.<name>`), at the span of every surviving function or constant whose type, a parameter or a body node holds the carrier `lib pkg:effect/Effect#Effect`. `packages/front/src/extract.ts` collects it beside `asyncAssumptions`. That import makes extract.ts a core seam (INV-EL-021): `tests/t-p5-08-adapter-boundary.test.ts` `EFFECT_SEAMS`, BEH-EL-025, INV-EL-021 and the traceability row gain it (plan commit c947260ab). Spec: EL-COMP-011 1.13 §7 *Assumption*; EL-BEH-007 1.4 (BEH-EL-027's gap paragraph becomes the enforced statement; the BEH-EL-025 seam list); invariants 1.20; traceability 1.13; README 1.345 (CCR-EL-341).
- Acceptance:
  - `npx vitest run packages/front/test/t-p5-17-effect-sequential-assumption.test.ts` → exit 0, 8 passed (gen block constant `block`, row constant `one`, function `twice` each carry `a:effect.sequential.<name>`, kind realm, at the declaration span, note verbatim; `bump` in the same module and the Effect-free module carry none; the note equals §7's quote in the spec file; unit cases of `effectAssumptions`)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 53 written, 9 changed (the Effect corpus modules: authorization-service, class-service-port, decisions-fail-closed, ledger-service, payment-port, payment-service, service-port, signature-history, workflow-effect-rows; assumptions only); `--check` → 53 byte-identical (twice: generator and step 72)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → 158 files, no diff (steps 74, 77 exit 0)
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, TSL-C3 271/335 (80.90 %), unchanged
  - R3 claims part (`jq '{verdict, steps, summary, register, theorems}'`, main vs branch): only `register` changes: 22 entries added, kind `realm`, level ASSUMED, scope declaration, each on its declaration: `a:effect.sequential.{Directory.findUser, SignatureHistory.signaturesFor, activate, allRow, authorize, catchRow, catchTagRow, checkout, failRow, flatMapRow, genRow, lookup, lookupName, mapRow, optionRow, processPayment, resolveAttribute, resultRow, signatureCount, succeedRow, syncRow, transfer}`. No removal; verdict, steps, summary and theorems unchanged. Reason: the deliverable itself (every report of a module using the adapter states §7).
  - `.reports/tsl/drt/pr.json` re-pinned (`pnpm ts-lean drt --profile pr` → PASS, 27604 cases, 0 divergences, seed 1592606800): only `modules[].tsirHash` of the 9 Effect modules changed (touches amended on main, 99fd4c4ad; no active task held it, D-14); the run also rewrote `.reports/tsl/drt/divergences.json` (`profile` nightly → pr), restored, not committed. `.reports/tsl/verify/report.json` committed with the digest (its sha256/bytes are in the digest; touches e0d4e8984, as T-P6-52 did).
  - spec gates: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (5 registries; 288 links; 335 registered, 335 cited)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): no scripts/, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config change)
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (ok); `node scripts/check-plan.mjs` exit 0; `node scripts/check-plan.mjs --touches-diff T-P5-17` exit 0 (all inside touches on main).
- Pre-review gate: `npx vitest run packages/front` exit 0 (178 files, 8946 tests); `npx vitest run packages/cli` exit 0 (41 files, 927 tests); `npx vitest run tests/t-p5-08-adapter-boundary.test.ts` exit 0 (5/5); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time, each exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 77-regeneration, 80-drt-pr, 88-census-generality-fresh.
- Tree: branch tree 2b2b5e6c2 (before this entry); base main e0d4e8984 (merged in).
- Baseline-only: n/a (no full run by the implementer, §7)
- Probes (implementer mutations, each → killing test in `t-p5-17-effect-sequential-assumption.test.ts`): M1 any `lib` type counts (`model === EFFECT_TYPE` dropped) → unit case (`option`); M2 every function → `bump carries none` + unit; M3 every constant → `a module without Effect carries none` + unit; M4 extract.ts no longer collects → 4 integration tests; M5 note changed → 3 tests; M6 span changed → 3 tests; M8 parameters not scanned → unit (`param`); M9 body not scanned → unit (`body`); M10 constant value not scanned → unit (`valued`); M11 constant type not scanned → unit (`typed`); M12 no recursion → unit; M13 null guard dropped → unit (`plain`'s null field, added after it first survived); M14 kind `external` → 3 tests; M15 prefix changed → 5 tests. M7 (the `Array.isArray` branch dropped) survived as equivalent (an array's `Object.values` are its elements); the branch was removed instead. Also `tests/t-p5-08-adapter-boundary.test.ts` failed before extract.ts joined `EFFECT_SEAMS` (seam gate live).
- Regenerated artifacts: changed: 9 TSIR goldens, the digest (register +22) and the verify report, the DRT pr pin (tsirHash of 9 modules); Lean corpus unchanged.
- Flakes: none.
- Evidence: commits d86221554, the code/tests commits on `tsl/T-P5-17-effect-sequential-assumption`.
- Deviations: (1) touches amended on main three times (all free; §6.3): `+.reports/tsl/drt/pr.json` (99fd4c4ad), `+spec/invariants.md +spec/traceability.md +tests/t-p5-08-adapter-boundary.test.ts` (c947260ab: the seam gate), `+.reports/tsl/verify/report.json` (e0d4e8984). (2) Kind `realm` with the id prefix `a:effect.sequential.` (not a numbered `a:realm.N`): §7 is no EL-COMP-007 §10 realm assumption, so no module-wide entry is added; verify's register treats it like `a:realm.4.<name>` (kind realm, scope declaration). (3) Ids are `<prefix><name>` like the async adapter's, so two corpus modules with a same-named Effect declaration would share one register id (it lists both modules); none does today.
- Open: none.
- Next: the reviewer runs the pre-merge gate (front, cli suites; tests/t-p5-08; steps 71-74, 77, 80, 88) and R4 (goldens → Lean corpus → digest; and re-pin `pr.json` if the rebase moves any corpus TSIR).


### 2026-12-18T12:50Z · wf112-rev-T-P5-17 · review (approved (train))
- Verdict: approved (train). Reviewer wf112-rev-T-P5-17, a different agent from the implementer; nothing taken from the implementer's log. Merge train (§9.1) named by this wave: no full gate and no merge by the reviewer; status stays review.
- §9 step 1: diff read against Deliverables, Out of scope, Pitfalls and ADR-EL-016. `effectAssumptions` (one located realm assumption `a:effect.sequential.<name>` per surviving function/constant whose result, params, body, or constant type/value holds a `lib` node of `pkg:effect/Effect#Effect`; note = EL-COMP-011 §7 verbatim) is collected in extract.ts beside `asyncAssumptions`. No TSIR kind added (no §7 exception). Pitfall: T-P6-72's `external` port-contract assumption is not duplicated (different id, kind and statement). Out of scope respected. Tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P5-17` → exit 0 (22 paths, all inside touches on main). Coverage check: in the 9 changed goldens every declaration with an Effect in its signature or body carries the assumption, and every declaration without one carries none (I checked against the fixtures/apps sources: evaluate, resolverNever, resolverAnonymous, lookupBalance, applyCredit, findReceipt x2, makeReceipt and withStoredReceipt are Effect-free).
- Deviations judged: (1) the four touches amendments on main (cf9043401, 99fd4c4ad, c947260ab, e0d4e8984) are plan commits and each is needed: the seam gate failed without extract.ts in EFFECT_SEAMS; the pr pin's tsirHash and the verify report's sha256 in the digest are derived from the changed goldens. Accepted. (2) The id `a:effect.sequential.<name>` with kind realm and no module-wide entry is accepted: §7 is not a numbered EL-COMP-007 §10 realm assumption, and an existing kind fits per Instructions 1. (3) Same-name collision in the register across modules: this follows the async adapter's existing `a:realm.4.<name>` convention, and no Effect declaration in today's corpus collides (`findReceipt` occurs in 2 modules but both are Effect-free). Nit, accepted, not a bounce. (4) Commit 2ea17823c dropped the explicit array branch: `Object.values` of an array is its elements, so the change is equivalent. Accepted.
- §9 step 2, acceptance re-run from the branch:
  - `npx vitest run packages/front/test/t-p5-17-effect-sequential-assumption.test.ts tests/t-p5-08-adapter-boundary.test.ts` → exit 0, 13 passed (8 + 5)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → 53 written, no diff; `gen-corpus-lean.mjs` → 158 files, no diff; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, TSL-C3 271/335 (80.90 %), no diff
  - R3 claims part (`jq '{verdict, steps, summary, register, theorems}'`, main vs branch): verdict, steps, summary and theorems identical. register: 97 → 119 entries, +22, all `a:effect.sequential.*` → realm. 0 removed, 0 other changes. Matches the implementer's list.
  - `.reports/tsl/drt/pr.json`: the diff vs main changes only `tsirHash` lines; step 80-drt-pr exit 0
  - spec gates: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (335 registered, 335 cited)
  - `pnpm check` exits 0 → left to the merge train (§9.1)
- §9 step 3, reviewer mutations (independent; run with the scratch script, each restored; killing test from the two targeted files):
  - R1 functions scanned on `fn.result` only → killed (unit: an Effect in the result, a parameter, the body…)
  - R2 `node.k === "lib"` guard dropped (model-id match alone) → SURVIVED. Equivalent on reachable inputs: only a `lib` type, a `libConst` or a `libCall` carries `model`. No value export of `effect` has the model id `pkg:effect/Effect#Effect` (that is the type), and any such expression's `type` would hold the lib type anyway. Nit, no bounce.
  - R3 constants scanned on `c.type` only → killed (unit)
  - R4 extract.ts collects only the first → killed (3 integration tests)
  - R5 constants before functions → killed (exact-three order + unit)
  - R6 recursion restricted to arrays → killed (unit)
  - R7 note altered (trailing space) → killed (3 tests)
  - R8 id built from the decl id instead of the name → killed (5 tests)
  - R9 each assumption emitted twice → killed (5 tests)
  - R10 kind `external` → killed (3 tests)
  - Gate probe: extract.ts stops collecting → `gen-tsir-goldens.mjs --check` reports the 9 Effect goldens stale (step 72 live)
  - 9/10 killed, 1 equivalent survivor (R2)
- §9 step 4, cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0; generators' outputs byte-identical (above).
- §9 step 5 pre-merge gate:
  - Rebase: `git rebase main` onto d2dd28a2b. The only new main commit is plan-only (T-P6-46 touches amend), so the rebased tree differs from the tested tree only in that .plan file; no conflicts. Merge commits linearized.
  - R4 on the rebased tree: TSIR goldens → Lean corpus → digest regenerated, no change, claims part as above.
  - `npx vitest run packages/front` → exit 0, 178 files / 8946 tests
  - `npx vitest run packages/cli` → exit 0, 41 files / 927 tests
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command, each exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 77-regeneration, 80-drt-pr, 88-census-generality-fresh
  - Cheap gates re-run after the rebase: exit 0
  - No §8.1 hub is held.
- Load: 8.33 8.57 11.51 12/3444 1243864. Flakes: none.
- baseline-only: n/a (no full run by the reviewer; train)
- train: ready

### 2026-12-18T13:35Z · wf112-train-1 · review → done
- Merge train wf112-train-1 (§9.1), carrying T-P5-17 then T-P6-46; not the reviewer of either task. Boarded on main d2dd28a2b with head dbfd1232a (handoff ends `train: ready`). Stack position 1: the branch is already on main, so its head is unchanged by the stack.
- R4 applied once on the stack top (T-P6-46's branch, see its handoff): TSIR goldens and Lean corpus unchanged; digest claims part identical to this branch's (`jq -S '{verdict, steps, summary, register, theorems}'`), report sha only.
- full gate: train wf112-train-1, `pnpm check` exit 0 on the stack top af289bdce (run-check: all steps passed; vitest 17411 passed, 3 failed = the 3 known `evaluate-decision.differential` tests; baseline-only: yes). Load during the run: 1-min peak about 46, 9.2 at the end.
- `pnpm check` exits 0 ticked from that run. Main did not move during the gate.
