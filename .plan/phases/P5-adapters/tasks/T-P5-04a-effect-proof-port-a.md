---
id: T-P5-04a
title: "Effect proof port: ClassServicePort, ServicePort, PaymentPort, SignatureHistory"
phase: P5
lane: adapters
status: done
owner: wf102-impl-T-P5-04a
claimed_at: 2026-12-17T07:12:58Z
size: M
priority: normal
depends_on: [T-P5-03b]
human_gate: null
touches:
  - "proof/TsLeanProofs/ClassServicePort.lean"
  - "proof/TsLeanProofs/ServicePort.lean"
  - "proof/TsLeanProofs/PaymentPort.lean"
  - "proof/TsLeanProofs/SignatureHistory.lean"
  - "proof/TsLeanProofs.lean"
  - ".plan/reports/P5-proof-port/T-P5-04a.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-E3]
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-04a — Effect proof port: ClassServicePort, ServicePort, PaymentPort, SignatureHistory

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-03b](T-P5-03b-effect-translate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md), [T-P5-08](T-P5-08-p508-normative.md)

## Goal

Port ClassServicePort, ServicePort, PaymentPort, SignatureHistory (≈ 17 theorems) to the new model, or document each as obsolete with evidence, in `.plan/reports/P5-proof-port/T-P5-04a.md`.

## Why

The PRD's headline use cases must be PROVEN in the new pipeline before cutover (ARCHITECTURE cutover checklist).

## Read first

- the legacy proofs
- the translated corpus modules
- EV-04, EV-13

## Deliverables

- ported proofs + the report file

## Instructions

1. Add imports to `proof/TsLeanProofs.lean` (append-only).
2. Use only the facade.

## Acceptance criteria

- [x] `lake build TsLeanProofs` exits 0
- [x] the axiom check passes
- [x] every listed theorem appears in the report
- [x] the verify digest is regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (gate: `packages/cli/test/verify.test.ts`); the claims part changes only by the added theorems (R2/R3)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't reintroduce Nat. Preconditions carry the domain.
- 'Obsolete' needs a concrete reason.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-17T07:50Z · wf102-impl-T-P5-04a · todo → claimed → in-progress → review
- Did: claimed per §5 (`9825745ee`); amended touches +`packages/cli/test/golden/corpus.report.digest.json` with an R2 acceptance line (`9d3feae4f`, §6.3/R1: the new theorems enter the digest). New `proof/TsLeanProofs/ServicePort.lean` (the port observation helpers `Ok`/`runEff` and their rewriting lemmas, shared by the other three files; INV-SVC-001 and the stubs), `ClassServicePort.lean`, `PaymentPort.lean` (`findReceipt_ok`/`findReceipt_eq`, `embed_id_apply`, INV-PP-001..003, ghost-log contract and stubs), `SignatureHistory.lean` (port contract, stub, instantiation lemma); four import lines appended to `proof/TsLeanProofs.lean`; report `.plan/reports/P5-proof-port/T-P5-04a.md` (legacy → new table, 17 rows). 15 of 17 legacy theorems restated over the emitted `EffM` definitions; `signatureCount_matches_signaturesFor` and `signatureCount_stub` are not portable: `signatureCount` is refused `TSL-E217` ← `SignatureHistory.signaturesFor` `TSL-E309` (R-External; `fixtures/golden/tsir/manifest.json`), filed as T-P6-72 (`9699abe46`, §6 step 5). Facade only (`TsLean`, `TsLean.Lib.Effect`, `TsLean.Array.findM_pure_total`); no `Nat` for a translated value (amount and `chargesIssued` are `JsNum`).
- Acceptance:
  - `lake build TsLeanProofs` → exit 0 (100 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (99 source files); `#print axioms` on each of the 16 new theorems: `propext`, `Classical.choice`, `Quot.sound` at most
  - every listed theorem appears in the report: 17/17 legacy rows (15 restated, 2 not portable with evidence)
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 816 theorems 816 PROVEN; `.reports/tsl/verify/report.json` restored (not in touches; T-P5-04b holds it), digest committed
  - `pnpm check` exits 0: deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (744 tasks valid, warnings only); `node scripts/check-plan.mjs --touches-diff T-P5-04a` → exit 0 (8 paths, all inside touches on main); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Pre-review gate: `npx vitest run packages/cli` (the digest is under `packages/cli/`) → exit 0, 36 files, 890 tests passed (`verify.test.ts` included: the committed digest equals the regenerated one); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0. No other check-step input changes (no TSIR, corpus, refusal or extraction change).
- Tree: `05698ed792662ee701ce746934dfcc82d0a9716d` (commit `3b4da0ac8`); base `9699abe46`.
- Baseline-only: n/a (no full check; the implementer does not run it, §7).
- Probes: implementer mutations: n/a, the diff is proofs, a report and a regenerated digest; it adds no guard, branch, refusal or fallback. No mutation runs (owner D-21, and the owner's request to defer mutation testing). Sanity probe: changing the `activate_stub_u1` expected name to "Adb" fails the build (`rfl` not definitionally equal).
- Regenerated artifacts: changed: digest claims part vs `main`: `verdict`, `steps`, `register` unchanged; `theorems` +30 entries, all `PROVEN` (16 ported theorems + 14 helper lemmas), 0 removed, 0 changed; `summary`: theorems/proven 786 → 816, theoremsAboutNoDeclaration 157 → 169, declarationsWithProvenTheorems 179 → 197. Siblings T-P5-04b..e also add theorems to the digest and import lines to `proof/TsLeanProofs.lean` (append-only): on a conflict keep every import line and regenerate the digest (R4/R5).
- Flakes: none (load 30–50 during the runs).
- Evidence: `.plan/reports/P5-proof-port/T-P5-04a.md`; commits `3b4da0ac8`, `9d3feae4f`, `9699abe46`.
- Deviations: 1. Orchestrator prompt said a reviewer had requested changes and the branch existed; on `main` the task was `todo` with no handoff and no branch, so this was a fresh claim (the prompt's NEW CLAIM line). 2. Touches amended (+digest, R1). 3. The two `signatureCount` theorems are recorded not portable rather than obsolete: the behaviour is still wanted; follow-up T-P6-72.
- Open: T-P6-72 (port-operation contract under R-External; the two SignatureHistory theorems).
- Next: the reviewer runs §9; `pnpm check` is the reviewer's (train or solo).


### 2026-12-17T08:40Z · wf102-rev-T-P5-04a · review → review (approved (train))
- Verdict: approved (train). Reviewer is a different agent from the implementer (wf102-impl-T-P5-04a); nothing below is taken from the implementer's log.
- Step 1 (diff): 8 paths, all in touches on `main` (`node scripts/check-plan.mjs --touches-diff T-P5-04a` → exit 0); tracker diff vs `main` empty; no hub (§8.1) touched. Deliverables met: four proof files + report; imports appended only (append-only respected). Facade only (`TsLean`, `TsLean.Lib.Effect`, `TsLean.Array.findM_pure_total`); no legacy `EL.*`. Pitfall "no Nat": amount and `chargesIssued` are `JsNum`; the only `Nat` is the ghost-log count (`List.countP`), proof bookkeeping as in the legacy file, acceptable. Each restated statement read against `proof/Proof/{ClassServicePort,ServicePort,PaymentPort,SignatureHistory}.lean`: same hypotheses and conclusions over `Ok`/`runEff`; INV-PP-002/003 replace `findReceipt state id = none` by the `find?` lookup it denotes (justified by the proven `findReceipt_ok`/`findReceipt_eq`), not a weakening. Non-vacuity: each port contract has a satisfying stub (`stub*_spec`) and the program runs to `.ok` on it (`rfl` theorems).
- Deviations judged against evidence: (1) fresh claim: accepted (claim commit `9825745ee` on `main`, no earlier handoff). (2) touches +digest: accepted (`9d3feae4f`, R1/R2 acceptance line). (3) 2 SignatureHistory theorems not portable: reproduced: `fixtures/golden/tsir/manifest.json` refuses `v:apps/signature-history.ts#SignatureHistory.signaturesFor` `TSL-E309` and `#signatureCount` `TSL-E217`; `lean/TsLeanCorpus/Apps/SignatureHistory.lean` has no `signatureCount`; concrete reason given, follow-up T-P6-72 filed (`9699abe46`). Accepted. (4) no mutations: accepted (user request to defer mutation testing; D-21; the diff adds no guard/branch/refusal/fallback).
- Rebase: onto `main` `7852506b9` (only a plan commit since the implementer's base `9699abe46`); clean, new heads `65c90351d`, `92924e184`.
- Step 2 acceptance (rebased tree):
  - `lake build TsLeanProofs` (after deleting the four new modules' and `TsLeanProofs` build outputs, forcing a rebuild) → exit 0, 100 jobs
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (99 source files)
  - every listed theorem in the report: 17/17 legacy rows checked against the legacy files' `theorem` lines (15 restated, 2 not portable with evidence). Nit: the report's helper list omits `PaymentPort.eq_of_run_eq` (it is in the digest); not blocking.
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 816/816 PROVEN; digest byte-identical to the committed one (deterministic, no R4 regeneration commit needed); `report.json` restored (T-P5-04b holds it)
  - `pnpm check` exits 0: left to the merge train (§9.1), unticked
- R4 digest claims vs rebased `main`: `verdict`, `steps`, `register` same; `theorems` 786 → 816: +30 added (all PROVEN, every one a `TsLeanProofs.{ClassServicePort,ServicePort,PaymentPort,SignatureHistory}.*` declaration of this diff), 0 removed, 0 changed; `summary` changes only `theorems`/`proven` 786 → 816, `theoremsAboutNoDeclaration` 157 → 169, `declarationsWithProvenTheorems` 179 → 197. Justified by the handoff above.
- Step 3 probes: mutation probes not run (user request 2026-12-17 to defer mutation testing until the end; D-21). The diff adds no guard, branch, refusal or fallback. Throwaway probe: forced rebuild of the four modules from source (above).
- Step 4 / pre-merge gate (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (744 tasks valid, 43 warnings, stale-tracker warning by design on a branch); `npx vitest run packages/cli` → exit 0, 36 files, 890 tests passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0. No other check-step input changes (no TSIR, corpus, refusal or extraction change).
- Load during the runs: 1-min 49–52 (`/proc/loadavg`); no flakes.
- Baseline-only: n/a (no full check by the reviewer; train).
- train: ready

### 2026-12-17T12:45Z · wf102-train-2 · review → done
- Train: wf102-train-2 (PROTOCOL §9.1), carried T-P5-04c, T-P5-04a, T-P5-04e, T-P5-13 in that order; every branch ended with `train: ready`. Stacked on `main` `69ef76c87` for the gate (gated top `48aa66525`), then rebased onto `main` `f1f29e94f` before the merge: 4 plan-only commits (T-P2-158 claim and touches amends: its task file and `.plan/TRACKER.md`), none in this train's paths, so only `node scripts/check-plan.mjs` was re-run (exit 0) per the §9 step 3 rule.
- Train work on this branch: the stack pick of `65c90351d` stopped on `proof/TsLeanProofs.lean` (append-only import block, both sides kept in stack order: T-P5-04c's lines, then this task's four) and on `packages/cli/test/golden/corpus.report.digest.json` (regenerated artifact: this branch's side taken; the stack-top R4 regeneration on T-P5-13 supersedes it). No other change.
- full gate: train wf102-train-2, `pnpm check` on the stack top `48aa66525` → exit 1 at check-step 68-test-time-budget, baseline-only: yes (no failure is the train's). (1) Step 68: `packages/front/test/lower-panic.test.ts > … > unknown-inspection: typeAt` over its 20020 ms allowance, still over when re-run alone (27423 ms, load1 16.66); it reproduces on `main` `69ef76c87` alone (27316 ms and 30470 ms, load1 13.8-16.9) as on the stack top (24825 ms and 32024 ms, load1 14.1): not the train's (§9.1 step 5, §11 rule 10). Every other test over budget in step 68 was within budget alone (load). (2) Because the gate aborts at step 68, the rest was run on the same top: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 70-front-hygiene … 90-report-claims (all 21 modules) → exit 0, each ok; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --vitest-only` → 17127 tests, the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) and 1 unexpected, `packages/cli/test/drt-gate.test.ts > … > leakyExit (shared worker, 3 cases)` ("expected 0 to be greater than 0" on the fault count), which passes re-run alone (`-t leakyExit`: 2 passed, load1 21.18): a load flake (§11 rule 10), outside the train's diff (no `packages/cli/src` or `packages/drt` change). Steps 10-67 and the static/Lean checks before 68 all ok in the full run (load1 19.4 at start, 51-69 during the front suite).
- Acceptance: `pnpm check` exits 0 → ticked from the train's full gate as baseline-only (above).
- Status: done.
