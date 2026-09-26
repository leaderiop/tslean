---
id: T-M0-10c
title: "Author ADR-EL-012…017 (Proposed)"
phase: M0
lane: process
status: review
owner: codex-r
claimed_at: 2026-09-26T08:08Z
size: M
priority: normal
depends_on: [T-M0-10b]
human_gate: null
touches:
  - "spec/decisions/012-*.md"
  - "spec/decisions/013-*.md"
  - "spec/decisions/014-*.md"
  - "spec/decisions/015-*.md"
  - "spec/decisions/016-*.md"
  - "spec/decisions/017-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-012, ADR-EL-013, ADR-EL-014, ADR-EL-015, ADR-EL-016, ADR-EL-017]
evidence: []
ccr: CCR-EL-096
---

# T-M0-10c — Author ADR-EL-012…017 (Proposed)

> **Status:** `review` · **Size:** M · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-10b](T-M0-10b-adrs-batch-b.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md), [T-P3-01](../../P3-ownership/tasks/T-P3-01-ownership-spec.md), [T-P5-01](../../P5-adapters/tasks/T-P5-01-effect-adapter-spec.md)

## Goal

ADRs for ownership, file layout, DRT, SMT claim levels, Effect-as-adapter and the rename exist as Proposed (the rename ADR is explicitly conditional on H-3).

## Why

They complete the normative record so every P2–P7 task can cite a decision instead of a research note.

## Read first

- [07 §3–§6](../../../../.research/07-aeneas-for-typescript.md)
- [08 §5 D-4…D-8](../../../../.research/08-review.md)
- [11-smt-z3](../../../../.research/11-smt-z3.md)
- [ARCHITECTURE §6 claim levels](../../../ARCHITECTURE.md)

## Deliverables

- six ADR files + `index.yaml` entries + a CCR row

## Instructions

1. ADR-EL-012 (ownership) lists the realm assumptions verbatim (they become report text).
2. ADR-EL-015 (claim levels) defines the five claim levels exactly as in ARCHITECTURE §6.
3. ADR-EL-017 (rename): status line `Proposed — conditional on H-3`.

## Acceptance criteria

- [x] registries, links and CCR checks exit 0
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't edit PRD.md to match ADR-EL-017. That's H-3 / T-P7-04.

## Out of scope

- The PRD amendment

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T08:38Z · codex-r · in-progress → review
- Did: authored ADR-EL-012 through ADR-EL-017 with the catalogue's exact decision sentences and T-5 structure; registered all six entries; recorded CCR-EL-096 after CCR-EL-095 as specification revision 1.101. ADR-EL-012 carries the verbatim realm-assumption report text, ADR-EL-015 reproduces all five ARCHITECTURE §6 claim levels exactly, and ADR-EL-017 uses the required `Proposed — conditional on H-3` status while recording that H-3 is approved and cutover execution remains deferred.
- Acceptance: Node 22.22.0 `node spec/scripts/check-registries.mjs` → 5 registries OK; `node spec/scripts/check-links.mjs` → 116 active links OK; `node spec/scripts/check-ccr.mjs` → 96 registered / 96 cited; `node scripts/check-plan.mjs` → 146 tasks valid; six-ADR structure/status/CCR and exact-content assertions → exit 0; `git diff --check main...HEAD` → exit 0; Node 22.22.0 `pnpm check` → exit 0, 53 test files / 280 tests and package typecheck passed.
- Evidence: implementation commits `cb0daaf` and `2d5af7f`; CCR-EL-096 in `spec/README.md` and each ADR header.
- Deviations: none; the append-only rebase retained CCR-EL-095 as revision 1.100 and placed CCR-EL-096 at revision 1.101.
- Open: none.
- Next: an independent reviewer must rerun every acceptance command and the full Node 22.22.0 gate, verify the exact realm assumptions and claim-level table, then merge or request changes.

### 2026-09-26T08:43Z · codex-root · review → approved
- Did: independently reviewed all six ADRs, their index entries and CCR registration; verified ADR-EL-012's realm assumptions, ADR-EL-015's five claim levels and ADR-EL-017's exact conditional status against the source documents.
- Acceptance: fresh and post-rebase Node 22.22.0 `pnpm check` runs both exited 0 with 53 test files / 280 tests and package typecheck passing; registries reported 5 valid registries, links reported 116 active links, CCR reported 96 registered / 96 cited, plan lint reported 146 valid tasks, and `git diff --check main...HEAD` exited 0.
- Evidence: implementation head `7872654`; clean task scope containing the six ADRs, decision index, specification changelog and task handoff only.
- Deviations: none.
- Open: none.
- Next: merge the approved branch under the main lock, mark T-M0-10c done and regenerate the tracker.
