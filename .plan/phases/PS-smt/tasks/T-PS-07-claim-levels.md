---
id: T-PS-07
title: "Claim levels in reports + the report-claims gate"
phase: PS
lane: evidence
status: review
owner: impl-T-CLAIM-05
claimed_at: 2026-10-06T04:19Z
size: M
priority: critical-path
depends_on: [T-PS-04, T-PS-10, T-PS-12, T-PS-20, T-P2-10, T-P4-05]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "spec/components/013-tsl-report.md"
  - "scripts/check-report-claims.mjs"
  - "scripts/check-steps/90-report-claims.mjs"
  - "spec/README.md"
kpis: [TSL-S8, TSL-S4]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-07 — Claim levels in reports + the report-claims gate

> **Status:** `todo` · **Size:** M · **Lane:** evidence · **Priority:** critical-path
> **Depends on:** [T-PS-04](T-PS-04-smt-replay.md), [T-PS-10](T-PS-10-early-return-encoding.md), [T-PS-12](T-PS-12-wire-spec-annotations.md), [T-PS-20](T-PS-20-report-counterexample-inputs.md), [T-P2-10](../../P2-translator/tasks/T-P2-10-cli-verify-report.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md)
> **Unblocks:** [T-PS-09](T-PS-09-ps09-normative.md), [T-P6-03a](../../P6-generality/tasks/T-P6-03a-generality-proofs-a.md), [T-P6-03b](../../P6-generality/tasks/T-P6-03b-generality-proofs-b.md), [T-P6-03c](../../P6-generality/tasks/T-P6-03c-generality-proofs-c.md)

## Goal

`report.json` carries per property: PROVEN (Lean), BOUNDED(N) (SMT), TESTED(K, seed) (DRT), REFUTED (confirmed counterexample), ASSUMED (trust points). `check-report-claims.mjs` fails if any PROVEN depends on a non-standard axiom, or any REFUTED lacks a replay record.

## Why

PRD §57: 'Lean kernel checks theorem' is fundamentally different from 'tool says verified'. The report must keep the levels separate (ARCHITECTURE §6, ADR-EL-015).

## Read first

- `spec/components/013-tsl-report.md` (T-P2-10)
- [ARCHITECTURE §6](../../../ARCHITECTURE.md)

## Deliverables

- the report changes + spec update + the gate script + a CCR row

## Instructions

1. A property's headline level is the strongest **sound** one available. Weaker levels are listed as supporting evidence.

## Acceptance criteria

- [x] `node scripts/check-report-claims.mjs` exits 0 on the corpus report
- [x] a tampered report (PROVEN with `sorryAx`) makes it exit 1
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-10-06T07:00Z · impl-T-CLAIM-05 · claimed → review (delivered by .tasks T-CLAIM-05, D-01 §3)
- Did: the combined claims report and its gate are delivered in full by `.tasks` T-CLAIM-05 on branch `tsl/T-CLAIM-05-report-command` (`ts-lean report`, `scripts/check-report-claims.mjs`, check step 90, spec 013 §7, CCR-EL-215 in `spec/README.md`). The three acceptance lines are the three of T-CLAIM-05 (exit 0 on the corpus report: `node scripts/check-report-claims.mjs` exit 0; tampered `sorryAx` PROVEN: exit 1; `pnpm check` exit 0, three KNOWN-FAILURE lines): commands and results are in T-CLAIM-05's handoff entry of the same date.
- Next: the reviewer merges both tasks in one `--ff-only` merge, sets both `done` and regenerates both trackers; T-PS-09 and T-P6-03a/b/c unblock.

### 2026-10-06T07:10Z · rev-T-CLAIM-05 · review → in-progress (changes requested on the delivering task)
- The delivering `.tasks` T-CLAIM-05 was bounced with findings F1-F4 (validator throws on malformed claims documents, prototype-key summary check, theorem trust lists unbound, two surviving mutations); see its handoff. Acceptance of this task is otherwise met on the corpus (gate exit 0; tampered sorryAx exit 1). Nothing merged.

### 2026-10-06T07:40Z · impl-T-CLAIM-05 · in-progress → review (F1-F4 fixed in the delivering task)
- The findings F1-F4 of `.tasks` T-CLAIM-05 are fixed on branch `tsl/T-CLAIM-05-report-command`; the three acceptance lines are unchanged and re-run there (gate exit 0 on the corpus, tampered sorryAx exit 1, `pnpm check`: see T-CLAIM-05's handoff). Nothing merged.

### 2026-10-06T09:30Z · impl-T-CLAIM-05 · in-progress -> review (F6 fixed in the delivering task)
- The round-3 finding F6 (a wide input made `claimInvariants` throw; `ts-lean report` crashed) is fixed on branch `tsl/T-CLAIM-05-report-command` (no call spread of an untrusted array; `ts-lean report` refuses an array of more than 50,000 elements with exit 2; spec 013 section 7 "Size limits"); acceptance lines unchanged and re-run there. Next: the reviewer merges both tasks in one `--ff-only` merge.
