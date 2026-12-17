---
id: T-P5-04c
title: "Effect proof port: LedgerAccounting, TransferSafety"
phase: P5
lane: adapters
status: review
owner: wf102-impl-T-P5-04c
claimed_at: "2026-12-17T07:12:55Z"
size: M
priority: normal
depends_on: [T-P5-03b]
human_gate: null
touches:
  - "proof/TsLeanProofs/LedgerAccounting.lean"
  - "proof/TsLeanProofs/TransferSafety.lean"
  - "proof/TsLeanProofs.lean"
  - ".plan/reports/P5-proof-port/T-P5-04c.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-E3]
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-04c — Effect proof port: LedgerAccounting, TransferSafety

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-03b](T-P5-03b-effect-translate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

Port LedgerAccounting, TransferSafety (≈ 18 theorems) to the new model, or document each as obsolete with evidence, in `.plan/reports/P5-proof-port/T-P5-04c.md`.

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
2. Ledger: restate conservation with the **unique-account-names** precondition Z3 found (EV-13/14) and safe-int balances. Record the old theorem's hidden Nat dependence.
3. Use only the facade.

## Acceptance criteria

- [x] `lake build TsLeanProofs` exits 0
- [x] the axiom check passes
- [x] every listed theorem appears in the report
- [x] the verify digest is regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (gate: `packages/cli/test/verify.test.ts`); the claims part changes only by the added theorems (R2/R3)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't reintroduce Nat. Preconditions carry the domain.
- 'Obsolete' needs a concrete reason.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-17T07:35Z · wf102-impl-T-P5-04c · in-progress → review
- Did: fresh claim (8304b3bda; the task was `todo`, no earlier branch or findings to fix). Ported all 18 legacy theorems to the emitted `TsLeanCorpus.Apps.LedgerService` (`lookupBalance`, `applyCredit`, `transfer`) in `proof/TsLeanProofs/LedgerAccounting.lean` (12 restated + EV-13a witness + supporting lemmas) and `proof/TsLeanProofs/TransferSafety.lean` (6 restated + exact two-account lemma `transfer_two_exact`); two import lines appended to `proof/TsLeanProofs.lean`; report `.plan/reports/P5-proof-port/T-P5-04c.md` (mapping table, hidden-`Nat` section, 0 obsolete). Conservation carries the unique-names precondition (EV-14) and integral balances (`IntBalances`); the legacy `hsuff` (a `Nat` truncation artefact) is dropped; safe-int is certified by success (the model fails `unsafeNumber` otherwise) and explicit in the two-account success theorems. Facade only (`TsLean.Spec` `pure_inj`/`bind_eq_pure_iff`/`mapM_eq_pure`/`Pw`, `JsNum.*_int_safe`); no `mvcgen`. Scope amendment on main: 78da261d8 `plan(amend)` touches +`packages/cli/test/golden/corpus.report.digest.json` (§8 R1/R3) and its R2 acceptance line.
- Acceptance:
  - `lake build TsLeanProofs` → exit 0 (95 jobs; no warning in the two new files)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, "94 source files; 8535 declarations … clean"
  - every listed theorem in the report → 18/18 rows (12 LedgerAccounting + 6 TransferSafety), 0 obsolete
  - `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 816 theorems 816 PROVEN (main: 786); run twice, digest byte-identical; `.reports/tsl/verify/report.json` (held by T-P5-04b) restored, not committed
  - `pnpm check` exits 0 → deferred to §9 step 5
- Pre-review gate: `npx vitest run packages/cli` → exit 0, 36 files, 890 passed (incl. verify.test.ts golden digest); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0. No other check-step input changed (no TSIR, corpus, assumption or census change).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (743 tasks valid, warnings only); `node scripts/check-plan.mjs --touches-diff T-P5-04c` exit 0 (6 paths, all inside touches on main).
- Tree: 5f023c64581587a9530f1807c84df9ea32563ab6 (commit 6027bdc11, before this entry); base 78da261d8.
- Baseline-only: n/a (no full run by the implementer, §7).
- Probes (implementer mutations; hand-applied to the emitted `lean/TsLeanCorpus/Apps/LedgerService.lean`, rebuilt, restored; the task adds no guard of its own, so the mutants target what the proofs pin): 4/4 killed.
  - M1 `amount <= 0` → `amount < 0` (le→lt) → `reject_invalid_amount_leaves_accounts`, `reject_insufficient_funds_on_empty_ledger`, `transfer_two_exact`, `transfer_conserves_general` fail
  - M2 credit `a.balance + amount` → `a.balance - amount` → `applyCredit_present`, `transfer_two_exact` fail
  - M3 debit callback `a.account === from` → `a.account === to` → `transfer_conserves_general`, `transfer_duplicate_names_break_conservation`, `transfer_two_exact` fail
  - M4 overdraft guard `if (source < amount)` dropped → `transfer_conserves_general`, `transfer_two_exact` fail
  - precondition `huniq_from` is necessary: `transfer_duplicate_names_break_conservation` proves the conclusion false without it (EV-13a witness on the emitted code).
- Regenerated artifacts: digest changed; claims part (`jq '{verdict, steps, summary, register, theorems}'`) vs main: verdict, steps, register unchanged; summary theorems/proven 786 → 816, declarationsWithProvenTheorems 179 → 184, theoremsAboutNoDeclaration 157 → 161; theorems: 30 added (23 `TsLeanProofs.LedgerAccounting.*`, 7 `TsLeanProofs.TransferSafety.*`), none removed or changed.
- Flakes: none.
- Evidence: `.plan/reports/P5-proof-port/T-P5-04c.md`; commits 76161394c (proofs), e650262e1 (digest), 6027bdc11 (report).
- Deviations: 1. `countName_eq_countPred` re-targeted to core `List.countP` (the legacy `EffectLean.countPred` is not part of the new model) — accepted, recorded in the report. 2. Rejection theorems generalised from `amount = 0` to every `k ≤ 0` (the emitted guard) — accepted.
- Open: siblings T-P5-04a/b/d/e also regenerate the digest and append to `proof/TsLeanProofs.lean`: the second to land rebases and regenerates the digest (§8 regenerated artifact; append-only import block keeps both lines).
- Next: reviewer re-runs the acceptance commands, re-applies emission mutants of its own, and runs the §9 step 5 gate.
