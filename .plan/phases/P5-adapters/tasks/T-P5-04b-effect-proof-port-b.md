---
id: T-P5-04b
title: "Effect proof port: PaymentIdempotency, AuthorizationSafety, DecisionsFailClosed"
phase: P5
lane: adapters
status: done
owner: wf102-impl-T-P5-04b
claimed_at: 2026-12-17T07:12Z
size: M
priority: normal
depends_on: [T-P5-03b]
human_gate: null
touches:
  - "proof/TsLeanProofs/PaymentIdempotency.lean"
  - "proof/TsLeanProofs/AuthorizationSafety.lean"
  - "proof/TsLeanProofs/DecisionsFailClosed.lean"
  - "proof/TsLeanProofs.lean"
  - ".plan/reports/P5-proof-port/T-P5-04b.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-E3]
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-04b — Effect proof port: PaymentIdempotency, AuthorizationSafety, DecisionsFailClosed

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-03b](T-P5-03b-effect-translate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

Port PaymentIdempotency, AuthorizationSafety, DecisionsFailClosed (≈ 11 theorems) to the new model, or document each as obsolete with evidence, in `.plan/reports/P5-proof-port/T-P5-04b.md`.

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
- [x] the verify report and digest are regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (gate: `packages/cli/test/verify.test.ts`); the claims part changes only by the added theorems (R2/R3)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't reintroduce Nat. Preconditions carry the domain.
- 'Obsolete' needs a concrete reason.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-17T08:35Z · wf102-impl-T-P5-04b · in-progress → review
- Note: the orchestrator prompt called this a "fix" after a change request; no prior review, branch or worktree existed (task was `todo` on `main`), so this is a fresh claim (b6ce0358d) and first implementation.
- Did: ported all 11 legacy theorems (PaymentIdempotency 2, AuthorizationSafety 3, DecisionsFailClosed 6) over the EMITTED corpus through the `TsLean` facade; 0 obsolete. New supporting lemmas: `findM_pure_eq` (x2, namespaced), `findReceipt_eq`, `processPayment_stored`, `authorize_run`. Effect results are stated two-stage (`run (f ..) = some (.ok eff)`, then `run (eff ())`); typed failures are `.thrown (.fail "..")`. `authorize_denial_is_typed` and `fault_is_not_denial` are strengthened (whole fault channel / every success value). No external hypotheses, no `Nat`. Report: `.plan/reports/P5-proof-port/T-P5-04b.md`. Imports appended (3 lines) to `proof/TsLeanProofs.lean`.
- Scope amendment (§6.3, f595b98fb on `main`): touches +`packages/cli/test/golden/corpus.report.digest.json` +`.reports/tsl/verify/report.json` (R1/R3: new theorems enter the digest), plus the R2 acceptance line.
- Acceptance:
  - `lake build TsLeanProofs` → exit 0 (Build completed successfully)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean; `#print axioms` on all 11: `propext, Classical.choice, Quot.sound` only
  - every listed theorem appears in the report → yes, 11/11 rows in `.plan/reports/P5-proof-port/T-P5-04b.md`
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 802 theorems PROVEN (main: 786). R3 claims comparison (`jq '{verdict, steps, summary, register, theorems}'`, main vs branch): verdict, steps, register unchanged; theorems: 16 added, 0 removed, 0 changed; summary: theorems/proven 786→802, declarationsWithProvenTheorems 179→192, theoremsAboutNoDeclaration 157→159 (the two `findM_pure_eq`). Re-run twice: report and digest byte-identical (determinism).
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b) applies: no scripts/, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config change)
- Pre-review gate:
  - `npx vitest run packages/cli` → exit 0, 36 files, 890 passed (includes `verify.test.ts`)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0, ok
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P5-04b` → exit 0 (8 paths, all inside touches on main); trackers unchanged on branch.
- Implementer mutations (hand-applied to the emitted corpus module, rebuilt, `lake env lean <proof file>`, restored): M1 stored `chargesIssued 0→1` → `processPayment_stored`; M2 guard `!(existing).isNone`→`(existing).isNone` → `processPayment_stored`; M3 stored `receipt := paymentId` → `processPayment_stored`; M4 `authorize` predicate drops the permission conjunct → `authorize_run`; M5 `(hit).isNone`→`!(hit).isNone` → `authorize_run`; M6 `evaluate` default `"Deny"→"Allow"` → `evaluate_denies_unless_admin`/`unwired_resolver_denies`/`anonymous_default_denies`; M7 `resolverAnonymous "none"→"admin"` → `anonymous_default_denies`; M8 `resolverNever "Unknown"→"admin"` → `unwired_resolver_denies`; M9 `if outage`→`if !outage` → `outage_fails_typed`/`healthy_path_resolves`; M10 outage `Effect.fail`→`return "Deny"` → `outage_fails_typed`. 10/10 killed. No Stryker/spool run (D-21).
- Hubs: none held. Append-only: `proof/TsLeanProofs.lean` import block (own 3 lines; siblings T-P5-04a/c/d/e append too: keep both on rebase).
- Open: `.reports/tsl/verify/report.json` is not in the §8 regenerated class, but every sibling that regenerates the digest rewrites it too; on a rebase conflict regenerate it with the verify command above rather than merging by hand. baseline-only: n/a (no full run by the implementer).

### 2026-12-17T07:40Z · wf102-rev-T-P5-04b · review (approved (train))
- Branch head reviewed: 18ca71115, already on `main` 7852506b9 (merge-base = main; no rebase needed, main unmoved at hand-off).
- §9.1 diff review: 8 paths, all inside the touches on `main` (`node scripts/check-plan.mjs --touches-diff T-P5-04b` → exit 0); tracker diff vs main empty. Deliverables met: 11/11 legacy theorems (`proof/Proof/{PaymentIdempotency,AuthorizationSafety,DecisionsFailClosed}.lean`) restated over the emitted `TsLeanCorpus.Apps.*` definitions through the `TsLean` facade; read each against its legacy statement: faithful, two strengthened (`authorize_denial_is_typed`: whole fault channel; `fault_is_not_denial`: about the program and every success value, the legacy one compared two literals). Spec-side `storedReceipt`/`holds` are tied to the emitted code by `findReceipt_eq`/`authorize_run`, not assumed. Pitfalls: no `Nat` (numbers stay `JsNum`), no obsolete claims, no external hypotheses. Import block: 3 appended lines only.
- Deviations judged: (1) fresh claim instead of a "fix": correct, the task was `todo` on main (claim b6ce0358d). (2) §6.3 amendment f595b98fb adding the digest and `.reports/tsl/verify/report.json` before editing: present on main, correct per R1/R3. (3) report.json is not a §8 regenerated artifact, so a train rebase conflict on it with a sibling T-P5-04a/c/d/e takes the branch off the train (§9.1 step 2); accepted as a stated merge risk, the fix is to regenerate with the verify command.
- Acceptance (re-run by the reviewer):
  - `lake build TsLeanProofs` → exit 0 (Build completed successfully, 98 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (8381 declarations, 8251 kernel-replayed)
  - every listed theorem appears in the report → yes, 11/11 rows in `.plan/reports/P5-proof-port/T-P5-04b.md`
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass; regenerated files byte-identical to the committed ones (determinism, and R4 on the main-based tree). Claims part vs main: verdict, steps, register identical; theorems 16 added (all PROVEN), 0 removed or changed; summary proven/theorems 786→802, declarationsWithProvenTheorems 179→192, theoremsAboutNoDeclaration 157→159 (the two `findM_pure_eq`). All explained by the handoff above.
  - `pnpm check` exits 0 → left to the merge train (§9.1 step 3).
- Pre-merge gate (§9 step 5, train): `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0 (ok); `npx vitest run packages/cli` → exit 0, 36 files, 890 passed (load 51.85).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warning only, by design on a branch); `--touches-diff T-P5-04b` → exit 0.
- §9 step 3 mutation probes: not run, per the owner's request in this run ("ignore running mutation test for now until we finish all", see D-21); the implementer's 10 hand mutants stand as recorded and are to be re-probed when mutation work resumes. No Stryker run.
- Hubs: none. baseline-only: n/a (no full run; the train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-17T10:20Z · wf102-train-1 · review → done
- Train: wf102-train-1 (PROTOCOL §9.1), carried T-P5-04d then T-P5-04b; stacked on `main` `daa0e8c60` for the gate, rebased onto `3b0ab320b` before the merge (a plan-only commit: one `.tasks` task file and `.plan/TRACKER.md`; tree outside the plan files identical to the gated top `1377c282d`, so nothing to re-run beyond `check-plan`, §9 step 3 rule).
- Train work on this branch: the stack rebase stopped on `proof/TsLeanProofs.lean` (append-only import block: both siblings' three lines kept, T-P5-04d's first, in stack order; spec `check-registries`/`check-links`/`check-ccr` exit 0) and on `packages/cli/test/golden/corpus.report.digest.json` (regenerated: this branch's side taken, then regenerated). R4 on the stack top: `lake build TsLeanProofs` → exit 0 (104 jobs); `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → verdict pass, 826 theorems, 826 PROVEN; committed as `T-P5-04b: train wf102-train-1 regenerates … after rebase` (digest and `.reports/tsl/verify/report.json`). Claims part vs `main`: verdict, steps, register identical; theorems +40, all PROVEN (T-P5-04d 24 + T-P5-04b 16), none removed or changed; summary theorems/proven 786 → 826, declarationsWithProvenTheorems 179 → 207 (+15 and +13 from the two handoffs), theoremsAboutNoDeclaration 157 → 159 (this branch's two `findM_pure_eq`); each explained by the two tasks' handoffs. No TSIR golden or Lean corpus input changed.
- full gate: train wf102-train-1, `pnpm check` on the stack top `1377c282d` → exit 0, `run-check: all steps passed` (no failures, not even the known baseline; load at start 23.04, at end 15.64).
- Acceptance: `pnpm check` exits 0 → ticked from the train's full gate.
- Status: done.
