---
id: T-M0-06
title: "Declare the Nat number model as an explicit assumption"
phase: M0
lane: legacy
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-27T05:16:28Z
size: S
priority: normal
depends_on: [T-M0-01]
human_gate: null
touches:
  - "src/report.ts"
  - "fixtures/assumptions/*.json"
  - "docs/unsupported-features.md"
  - "docs/troubleshooting.md"
  - "proof/Proof/NumberGuardErasure.lean"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/README.md"
kpis: [TSL-S4]
adrs: []
evidence: [EV-04]
ccr: CCR-EL-110
---

# T-M0-06 — Declare the Nat number model as an explicit assumption

> **Status:** `review` · **Size:** S · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-07](T-M0-07-fix-utf16-sort.md), [T-M0-EXIT](T-M0-EXIT-m0-exit.md)

## Goal

The legacy verification reports (the report legs in `src/report.ts`) and the user docs say, in plain words, that TS `number` is modelled as Lean `Nat` (non-negative integers; subtraction saturates at 0; fractions, NaN and Infinity are outside the model), and that the `NumberGuardErasure` theorems are only about that restricted model.

## Why

EV-04: on the same ledger input, TS yields −2 and the model yields 0. Until the new pipeline replaces the model (P1/P2), the honest fix is to **declare** it (PRD §28 trust boundary; harness honesty rules). `NumberGuardErasure` proves that a guard reduces to positivity, which is vacuous under Nat (08 P-4).

## Read first

- [EV-04](../../../../.research/evidence/EVIDENCE-LOG.md)
- [08-review P-1, P-4](../../../../.research/08-review.md)
- `fixtures/assumptions/*.json` (assumptions/0 format)
- `src/report.ts` (how assumptions reach the report)

## Deliverables

- an assumption entry (id `ASM-NUM-NAT`) emitted for every report leg in `src/report.ts` whose fixture uses `number` (only those legs produce reports; review I16), via the existing assumptions/0 side-files
- docs updates (unsupported-features: the number row; troubleshooting: 'why does my subtraction theorem hold?')
- a doc-comment paragraph in `proof/Proof/NumberGuardErasure.lean`
- a note on the `number → Nat` subset rule (SUB-R-018) in `spec/subset/002-supported-subset-v1.md` citing a new CCR row (the citation site `check-ccr` requires)

## Instructions

1. List the report legs in `src/report.ts` and which fixtures they cover. Add `ASM-NUM-NAT` to those fixtures' assumption side-files.
2. Run `node --experimental-strip-types spec/scripts/verification-report.ts --validate` to confirm the reports include it.
3. Update the docs, the proof doc comment and the subset rule note, and add the CCR row.

## Acceptance criteria

- [x] `node --experimental-strip-types spec/scripts/verification-report.ts --validate` exits 0 and its output lists ASM-NUM-NAT for each number-using leg
- [x] `grep -n "Nat" docs/unsupported-features.md` shows the new row
- [x] `node spec/scripts/check-ccr.mjs` exits 0
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't change the extractor's number mapping here. The real fix is the JsNum model (T-P1-03/04 + P2).

## Out of scope

- Changing `number → Nat` in `src/extract.ts`

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T05:27Z · omp-proc-m0-06 · in-progress → review
- Did: reserved CCR-EL-110 in the claim commit (main `b57d69d`, race check passed); added the `ASM-NUM-NAT` assumptions/0 entry to the two report legs whose fixture uses `number` — `fixtures/assumptions/ledger-service.json` (+LED-A1..A3) and `fixtures/assumptions/payment-service.json` (+PAY-A1..A2); `authorization-service` uses no `number` (golden has zero `Nat`) and deliberately gets no entry. `src/report.ts` (`769674c`): `runForAllLegs` now prints each leg's declared assumption ids so the validator output shows the declaration (and its deliberate absence on number-free legs), and `validateReport` fails any report whose verified golden lowers `number` to `Nat` without `ASM-NUM-NAT` — derived from the golden, so the gate tracks what is actually verified, not a hardcoded leg list. Docs/proof/spec (`618478a`): new "Numbers — `number` is `Nat` (declared assumption)" section in `docs/unsupported-features.md`; "Why does my subtraction theorem hold?" section in `docs/troubleshooting.md`; a declared-assumption paragraph in `proof/Proof/NumberGuardErasure.lean`'s module docstring (comments only, no Lean semantics touched); SUB-R-018's lowering cell now declares the assumption citing CCR-EL-110, EL-SUBSET-002 bumped to revision 1.1 with a Change History row; `spec/README.md` Change History gained row 1.114 (CCR-EL-110) and its Revision line reads 1.114.
- Acceptance: `node --experimental-strip-types spec/scripts/verification-report.ts --validate` → exit 0; output lists `payment-service: assumptions PAY-A1, PAY-A2, ASM-NUM-NAT`, `ledger-service: assumptions LED-A1, LED-A2, LED-A3, ASM-NUM-NAT`, `authorization-service: assumptions AUTH-A1, AUTH-A2` (number-free leg, no entry); double run byte-identical; negative probe — renaming the id in the side-file → exit 2 with `VIOLATION (fixtures/apps/ledger-service.ts): number → Nat model in play without a declared ASM-NUM-NAT assumption (SUB-R-018, CCR-EL-110)`, restored → exit 0 (the new behaviour fails if it regresses). `grep -n "Nat" docs/unsupported-features.md` → lines 28/31/38/39 incl. the new section and row. `node spec/scripts/check-ccr.mjs` → exit 0, `109 registered, 109 cited, coverage OK`; `node spec/scripts/check-registries.mjs` → 0; `node spec/scripts/check-links.mjs` → 0 (148 links); `node spec/scripts/check-subset-rules.mjs` → 0 (128 rules, 31 diagnostics); `node spec/scripts/check-doc-examples.mjs` → 0. `pnpm check` → exit 0 in the worktree (legacy legs PROVEN, Vitest green, determinism double-run, TsLean/TsLean.Examples builds + axiom audits clean, fixture ratchet, package typecheck); `node scripts/check-plan.mjs` → exit 0 (147 tasks; 1 known §8 append-only warning: spec/README.md shared with T-P4-01); `git diff --stat main...HEAD` → 9 files, all inside `touches` plus this task file; no committed timestamps or randomness (the gate's dashboard `generatedAt` rewrite was restored, untracked `.lake` build artifacts removed).
- Evidence: branch `tsl/T-M0-06-number-assumption` at `618478a` (+ this flip); worktree `../tsl-T-M0-06`; CCR-EL-110 registered at spec/README.md revision 1.114, cited in EL-SUBSET-002 revision 1.1 (SUB-R-018 row + Change History) and in the docs/proof text.
- Deviations: none. Notes: the validator's Nat detection reads the golden `.lean` rather than the fixture source — honest and drift-proof, same discriminator the proofs are checked against. `check-subset-rules` counts `SUB-R-\d{3}` tokens doc-wide and rejects duplicates, so the EL-SUBSET-002 Change History row says "the R-1 number → Nat type rule" instead of repeating the id.
- Open: spec/README.md's Change History cell is append-only-shared with in-flight T-P4-01 (ccr CCR-EL-109): on rebase keep both entries newest-first and renumber mine if theirs lands as 1.114 first (PROTOCOL §8).
- Next: reviewer re-runs every acceptance command from a clean checkout of the branch, reads the diff against Deliverables/Out of scope (no `src/extract.ts` change), then merges; TRACKER regenerates on main at merge, never on the branch.
