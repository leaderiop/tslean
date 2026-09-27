---
id: T-P1-12
title: "Normative layer for P1 ADRs"
phase: P1
lane: lean
status: review
owner: omp-lean-p1-07
claimed_at: 2026-09-27T04:37:10Z
size: S
priority: normal
depends_on: [T-P1-06, T-P1-08, T-P1-09]
human_gate: null
touches:
  - "spec/behaviors/*.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-007, ADR-EL-008, ADR-EL-009, ADR-EL-011]
evidence: []
ccr: CCR-EL-108
---

# T-P1-12 — Normative layer for P1 ADRs

> **Status:** `todo` · **Size:** S · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-06](T-P1-06-jsstring.md), [T-P1-08](T-P1-08-map-set-math-object.md), [T-P1-09](T-P1-09-spec-facade.md)
> **Unblocks:** [T-P1-EXIT](T-P1-EXIT-p1-exit.md)

## Goal

ADR-EL-007/008/009/011 have BEH/INV entries (e.g. INV 'every JsNum grid row agrees with Node', enforced by step 49) and traceability rows. They have no user-visible CLI scenario, so they're accepted with the qualification 'library-level; scenarios arrive with the translator (P2)' (template T-5).

## Why

Harness CC-P3 (review I6).

## Read first

- `.harness/20-appendices/templates.md` T-3, T-4, T-5

## Deliverables

- the entries + a CCR row

## Instructions

1. Allocate ids contiguously from the high-water mark.

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- The flips (T-P1-EXIT)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T05:05Z · omp-lean-p1-07 · in-progress → review
- Did: `spec/behaviors/001-tslean-foundation.md` (EL-BEH-001, first behavior doc): BEH-EL-001..004 give ADR-EL-007/008/009/011 their normative REQUIREMENT fences — the `JsResult` completion model with `partial_fixpoint` and mandatory `@[partial_fixpoint_monotone]` registration, the EL-COMP-006 checked-integer rows plus Node-grid agreement, the UTF-16 `JsString` contract, and the `TsLean.Spec` stable-surface rule with the H-7 single-migration clause. Each behavior carries the library-level acceptance qualification ("scenarios arrive with the translator (P2)"). `spec/behaviors/index.yaml`: EL-BEH-001 registered. `spec/invariants.md` 1.1: INV-EL-001..005 (Node grid agreement for numbers/strings/arrays/collections, axiom hygiene, fault-channel distinguishability, monotone-combinator registration) each with Source/Implication/Enforcement bound to real `pnpm check` steps 49/51/52. `spec/traceability.md` 1.1: §1 behavior→source, §2 invariant→gate/test, §3 decision→invariant (the four ADRs), §4 test-file map. spec/README.md Change History 1.112 (CCR-EL-108).
- Acceptance: spec gates → `check-registries: 5 registries OK`, `check-links: 148 active links OK`, `check-ccr: 105 registered, 106 cited, coverage OK` (CCR-EL-108 registered + cited in EL-BEH-001, invariants 1.1, traceability 1.1); `pnpm check` on the branch → exit 0 (PNPM-CHECK-EXIT:0, 8 check-steps); `git diff --stat main...HEAD` confined to the touches list + this task file; ids allocated contiguously from the high-water marks (BEH-EL-001, INV-EL-001 — both registries were empty).
- Evidence: branch commit 0fb24b5; worktree ../tsl-T-P1-12.
- Deviations: Change History taken as 1.112 (not Main's suggested 1.111) because my own in-flight T-P1-11 branch already holds 1.111 — whichever branch merges second renumbers per §8.
- Open: none. The ADR status flips themselves stay with T-P1-EXIT (out of scope).
- Next: reviewer re-runs the spec gates + `pnpm check`; T-P1-EXIT flips ADR-EL-007/008/009/011 to Accepted on the strength of these entries; P2 behaviors extend EL-BEH-001 with CLI-level scenarios.
