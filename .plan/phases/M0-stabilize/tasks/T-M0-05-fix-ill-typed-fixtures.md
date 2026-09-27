---
id: T-M0-05
title: "Make every fixture type-valid (empty the baseline)"
phase: M0
lane: legacy
status: review
owner: codex-m0-05
claimed_at: 2026-09-26T22:41:34Z
size: L
priority: normal
depends_on: [T-M0-04]
human_gate: null
touches:
  - "fixtures/apps/*.ts"
  - "fixtures/type-baseline.json"
  - "fixtures/golden/*"
  - "proof/Proof/*.lean"
  - "tests/**"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/process/definitions-of-done.md"
  - "packages/front/test/project.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: [EV-05]
ccr: CCR-EL-102
---

# T-M0-05 — Make every fixture type-valid (empty the baseline)

> **Status:** `review` · **Size:** L · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-04](T-M0-04-fixture-typecheck-gate.md)
> **Unblocks:** [T-M0-07](T-M0-07-fix-utf16-sort.md), [T-M0-EXIT](T-M0-EXIT-m0-exit.md)

## Goal

`fixtures/type-baseline.json` is empty (`[]`), and every legacy gate (goldens, proofs, BDD, differential tests) is still green.

## Why

The new front-end refuses ill-typed files (ADR-EL-006). Leaving 10 ill-typed fixtures would make the P0 parity report meaningless and hide real specification bugs. For example, `class-service-port.ts` declares `Effect<string, string, never>` while it actually requires `Directory` (EV-05).

## Read first

- [EV-05 table](../../../../.research/evidence/EVIDENCE-LOG.md)
- each failing fixture and its golden triple (`fixtures/golden/<name>.{elir.json,lean,map.json}`)
- the proofs that import each golden (`grep -l <Namespace> proof/Proof/*.lean`)

## Deliverables

- the 10 fixtures corrected at the **type level** (declared types, error channels, optional fields); runtime behaviour unchanged unless a real bug is found and recorded
- regenerated legacy goldens for each changed fixture (same commands `scripts/run-check.mjs` uses), with proofs updated only where the type change forces it
- a fixtures README change-history entry, plus a CCR row **cited in `spec/process/definitions-of-done.md`** (the 'Recorded gaps'/type-baseline note), because `check-ccr` only counts citations in spec/, .harness/ and PRD.md outside spec/README.md (review B10)

## Instructions

1. Work fixture by fixture. For each, read the tsc error, decide **type bug in the fixture** vs **gap in tsconfig** (e.g. a required option), and write the decision in the handoff log.
2. Error-channel mismatches (`string` vs a literal error union): fix the declaration (`Effect.Effect<A, "AuthorizationDenied">` requires the failing value to be typed as the literal; use `as const` or a typed constant), **not** by widening the declared type, unless the intent was the wider type.
3. Requirement mismatches (`R = never` declared but `Directory` required): declare the real requirement. This changes what the verified function claims, so re-read the proof statement and adjust its hypotheses if needed.
4. Optional-vs-required property errors: align the interface with the object construction (`fields?:` vs `fields: … | undefined`). Prefer the form the qadi original uses, if the fixture mirrors qadi.
5. After each fixture: regenerate its goldens, run its `cli check` leg from `scripts/run-check.mjs`, and remove its baseline entry.
6. When all are fixed, set the baseline to `[]` and run `pnpm check`.

## Acceptance criteria

- [x] `cat fixtures/type-baseline.json` is `[]`
- [x] `node scripts/check-fixture-types.mjs` exits 0
- [x] `node_modules/.bin/tsc -p fixtures/tsconfig.json --noEmit` exits 0
- [x] every proof leg in `scripts/run-check.mjs` still reports PROVEN (paste the summary)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't make a fixture type-check by adding `as` casts or `any`. That hides the defect the gate exists to catch.
- Changing a declared Effect error or requirement type can change the ELIR golden. That's expected: regenerate and review the diff, don't hand-edit goldens.
- Several fixtures mirror real qadi code. If qadi's original is also ill-typed under strict mode, record that as a finding for the qadi owner (don't edit ../qadi).

## Out of scope

- Changing extractor/emitter behaviour (except what a type fix forces through the goldens)
- Porting proofs to the new pipeline (P2/P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T23:12Z · codex-m0-05 · in-progress → review
- Did: emptied `fixtures/type-baseline.json`; corrected all ten fixture contracts without `any` or general casts; regenerated ELIR/Lean/source-map triples for every changed fixture; updated the four proofs forced by newly explicit constants/guards; changed the project-loader integration test from the obsolete 12-error expectation to zero; and recorded CCR-EL-102 in the master spec, DoD, and fixture history. Fixture decisions: `authorization-service` keeps the literal `AuthorizationError` via a typed constant; `class-service-port` declares `Directory` in `R`; `decisions-fail-closed` keeps the literal `EvalError` via a typed constant; `field-path-project` uses qadi's plain-object type predicate while retaining the extractor-recognized guard; `json-get-by-path` does the same with a nested positive narrowing; `policy-field-options` and `policy-history-options` make `fields` optional like qadi; `policy-relationship-signature` makes `depth`, `fields`, `signerRole`, and `params` optional like qadi; `service-port` declares `DatabaseService | AuditService` in `R` and keeps `PortError` literal; `signature-history` declares `SignatureHistory` in `R`.
- Acceptance: `cat fixtures/type-baseline.json` → exactly `[]`; `node scripts/check-fixture-types.mjs` → exit 0, 0 diagnostics / 0 files; pinned `node_modules/.bin/tsc -p fixtures/tsconfig.json --noEmit --pretty false` → exit 0; focused `field-path-project` + `json-get-by-path` differentials → 2 files / 31 tests; all ten focused `cli check` legs → PROVEN (authorization 3, class service 3, decisions 6, field path 1, JSON path 6, policy fields 3, policy history 5, relationship/signature 11, service port 5, signature history 3), and `cli contract service-port` → pass; final post-rebase `pnpm check` → exit 0, determinism 47/47 fixtures, Vitest 56/56 files and 293/293 tests, TsLean 90-declaration axiom audit clean, package typecheck passed; `check-ccr` → 102/102; links → 117; registries → 5; plan → 146 tasks valid.
- Evidence: implementation `67714f1`; in-progress state `da2b5fb`; loader-test correction `885ae67`; CCR/docs `bfe35d8`; `fixtures/type-baseline.json`; regenerated `fixtures/golden/<name>.{elir.json,lean,map.json}` for all ten fixtures.
- Deviations: six affected fixtures had no previously tracked golden triple despite the task's assumption that every failing fixture had one; deterministic triples were added for them rather than silently omitting the requested generated evidence. Source fixes were initially batched to establish the zero-diagnostic compiler result, then every affected fixture was regenerated and checked individually. No extractor/emitter behavior changed.
- Open: none. The final full gate's generated dashboard timestamp was restored, its untracked Lean build artifacts were removed, and the unrelated primary-worktree dashboard modification was never touched.
- Next: an independent reviewer should inspect `main...HEAD`, verify the fixture-by-fixture contract decisions against qadi where noted, rerun all acceptance commands and axiom hygiene from a fresh review worktree, then approve or request changes; do not merge without that review.

### 2026-09-27T08:05Z · omp-reviewer · review → merge (approved)
- Reviewer re-verification: rebased onto main (10 merges since fork); re-ran full battery — pnpm check exit 0 (fixture ratchet at 0 diagnostics, determinism double-run in chain), spec registries/links/ccr exit 0 (108 registered/108 cited), scope = touches except one §6.3 addition below.
- §6.3 touch addition by reviewer: packages/front/test/project.test.ts — the baseline ratchet test itself (12 diagnostics → 0 assertions); implementer (stopped, budget handoff) fixed the test but omitted the touches entry. Recorded here at merge.
- Change History renumbering per §8: CCR-EL-102 row 1.107 → 1.113 (registration order; 1.107 taken by CCR-EL-103).
