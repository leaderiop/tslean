---
id: T-M0-10b
title: "Author ADR-EL-007…011 (Proposed)"
phase: M0
lane: process
status: review
owner: codex-b
claimed_at: 2026-09-26T07:48:01Z
size: M
priority: normal
depends_on: [T-M0-10a]
human_gate: null
touches:
  - "spec/decisions/007-*.md"
  - "spec/decisions/008-*.md"
  - "spec/decisions/009-*.md"
  - "spec/decisions/010-*.md"
  - "spec/decisions/011-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-007, ADR-EL-008, ADR-EL-009, ADR-EL-010, ADR-EL-011]
evidence: [EV-07, EV-17, EV-21, EV-22]
ccr: CCR-EL-094
---

# T-M0-10b — Author ADR-EL-007…011 (Proposed)

> **Status:** `in-progress` · **Size:** M · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-10a](T-M0-10a-adrs-batch-a.md)
> **Unblocks:** [T-M0-10c](T-M0-10c-adrs-batch-c.md), [T-P1-01](../../P1-lean-core/tasks/T-P1-01-lake-setup.md), [T-P1-03](../../P1-lean-core/tasks/T-P1-03-jsnum-spec.md)

## Goal

ADRs for the Lean semantics (carrier, JsNum, JsString, loop lowering, VC facade) exist as Proposed.

## Why

These fix the soundness-critical modelling choices before the Lean lane starts (P1). The evidence is fresh (EV-07, EV-17, EV-21, EV-22), and the reasoning belongs in the normative record, not only in `.research/`.

## Read first

- [reference/LEAN-carrier-notes.md](../../../reference/LEAN-carrier-notes.md)
- [reference/JSNUM-semantics.md](../../../reference/JSNUM-semantics.md)
- [reference/JSSTRING-ARRAY-semantics.md](../../../reference/JSSTRING-ARRAY-semantics.md)
- [08-review §5 D-1, D-2, D-3, D-9](../../../../.research/08-review.md)

## Deliverables

- five ADR files + `index.yaml` entries + a CCR row

## Instructions

1. ADR-EL-008 (JsNum) must include the carrier comparison table (Except / Option / ExceptT…Option / ExceptT…OptionT) with the evidence ids.
2. ADR-EL-008 must include the −0 folding argument and the list of sign-observing operations refused.
3. ADR-EL-011 (VC facade) must state the inherited limits (no return from nested loops, no labeled outer break) and the live-iteration refusal.
4. ADR-EL-011 must name the migration trigger (the `Std.WP` release) and state that user proofs never call `mvcgen` directly.

## Acceptance criteria

- [ ] registries, links and CCR checks exit 0
- [ ] each ADR cites at least one EV id
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep the numbers contiguous with batch a.

## Out of scope

- Implementing any of it (P1/P2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T07:56Z · codex-root (takeover from codex-b) · in-progress → review
- Did: completed ADR-EL-007 through ADR-EL-011, registered the contiguous Proposed decisions, and recorded CCR-EL-094; took over final verification after the original implementer exhausted workspace credits.
- Acceptance: `node spec/scripts/check-registries.mjs` → 5 registries OK; `node spec/scripts/check-links.mjs` → 104 active links OK; `node spec/scripts/check-ccr.mjs` → 94 registered/cited; ADR evidence check → every ADR cites EV evidence; Node 22.22.0 `pnpm check` → exit 0, 46 files / 249 tests.
- Evidence: implementation commit `7f74cd3`; CCR-EL-094 in `spec/README.md` and each ADR header.
- Deviations: implementation was produced by codex-b and finalized by codex-root after that agent hit its workspace-credit limit; no scope change.
- Open: none.
- Next: independent reviewer must preserve concurrent CCR history when rebasing and rerun every acceptance command.
