---
id: T-M0-15
title: "Idiom-freeze ratchet (evidence for ADR-EL-001)"
phase: M0
lane: legacy
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-27T06:20:43Z
size: S
priority: normal
depends_on: [T-M0-13, T-M0-01]
human_gate: null
touches:
  - "scripts/check-steps/13-idiom-freeze.mjs"
  - "scripts/idiom-freeze-baseline.json"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-113
---

# T-M0-15 — Idiom-freeze ratchet (evidence for ADR-EL-001)

> **Status:** `todo` · **Size:** S · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-13](T-M0-13-check-steps.md), [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md)

## Goal

A check step fails if the legacy pipeline grows past the frozen baseline: SUB-R rule count, `src/extract.ts` line count, or the set of legacy `E0NN` codes. The baseline file lists the frozen values.

## Why

ADR-EL-001 freezes idiom rounds. Without enforcement it's a wish, and the evidence shows the growth pattern continues by default (the working tree added 266 lines during research; 08 P-11).

## Read first

- `spec/subset/002-supported-subset-v1.md`
- `src/extract.ts`
- `.plan/reports/M0-baseline.md`

## Deliverables

- the step + baseline + a DoD row + CCR row

## Instructions

1. Soundness fixes (T-M0-06/07/08) may change these numbers. They update the baseline file **in the same commit**, with a reason in the commit message.

## Acceptance criteria

- [ ] `pnpm check` passes
- [ ] adding a dummy SUB-R row (scratch) makes the step fail
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T09:35Z · omp-lean-p1-04 · in-progress → review
- Did: `scripts/check-steps/13-idiom-freeze.mjs` (band 10–19 static) — fails when any of the three legacy measures grows past `scripts/idiom-freeze-baseline.json`: SUB-R rule rows in `spec/subset/002-supported-subset-v1.md`, `src/extract.ts` line count, and the set of `E0NN` diagnostic codes under `src/**/*.ts` (extraction excludes `U+E0NN` Unicode code-point comment references, which previously masqueraded as a code). Baseline frozen at abe2d6f per ADR-EL-001/H-2 with an `adjustments` ledger: T-M0-08 (2b6c134, CCR-EL-112) is recorded as the first sanctioned adjustment (rules 128→129, extract.ts 5009→5108, +E027) — its soundness fix landed while this task was in flight, per task instruction 1. The step also runs standalone via a direct-invocation guard. `spec/process/definitions-of-done.md`: Revision 1.88, Change History row, and DoD row 16 (appended, never inserted). `spec/README.md`: Change History 1.118 citing CCR-EL-113 (reserved in plan(reserve) 7a775bb after CCR-EL-112 turned out to be taken by the in-flight T-M0-08).
- Acceptance: `pnpm check` → exit 0 (60 files / 340 tests; step 13 runs in the static band: "idiom-freeze: within baseline (SUB-R rules 129/129, extract.ts 5108/5108 lines, codes 32/32)"); scratch verification — a dummy `SUB-R-999` row appended to the subset spec makes the step fail with exit 1 and a clear growth message (reverted, step passes again); the extract-lines and diagnostic-code failure paths verified the same way (5000-cap → "extract.ts grew"; E053 removed from allowlist → "new legacy diagnostic code(s) appeared: E053"); `node spec/scripts/check-registries.mjs` / `check-links.mjs` / `check-ccr.mjs` → all exit 0 (113 registered, 113 cited); `git diff --stat main...HEAD` confined to touches + task file.
- Evidence: branch `tsl/T-M0-15-idiom-freeze`; `scripts/idiom-freeze-baseline.json` (frozen abe2d6f + T-M0-08 adjustment ledger), `scripts/check-steps/13-idiom-freeze.mjs`.
- Deviations: (1) a CCR turned out to be required after all — the deliverables list said "+ CCR row", and EL-PROC-02's own convention numbers every merge-gate addition by revision with a CCR citation (1.83→091, 1.98→098 precedent); coordinator pre-authorized reserving CCR-EL-112 under the claim mutex, but 112 was already reserved by the in-flight T-M0-08, so **CCR-EL-113** was reserved instead (plan(reserve) 7a775bb on main) and the register row is 1.118 (T-M0-08's merge took 1.116/1.117 territory). (2) Rebase on main picked up T-M0-08's merge (2b6c134/57435e2) and T-M0-18's claim — baseline values measured fresh post-rebase, with T-M0-08 recorded as the first baseline adjustment rather than silently absorbed. (3) Definitions-of-done overlap with in-flight T-M0-08 (flagged by check-plan warning and resolved by the coordinator's correction): their row-12 tally edit and my row 16 + revision bump are disjoint hunks; rebase was clean.
- Open: none.
- Next: T-M0-EXIT can cite DoD 16 as the enforcement evidence for ADR-EL-001.
