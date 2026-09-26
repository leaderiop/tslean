---
id: T-M0-10a
title: "Author ADR-EL-001…006 (Proposed)"
phase: M0
lane: process
status: review
owner: codex-b
claimed_at: 2026-09-26T09:13:28+02:00
size: M
priority: normal
depends_on: [T-M0-01]
human_gate: null
touches:
  - "spec/decisions/001-*.md"
  - "spec/decisions/002-*.md"
  - "spec/decisions/003-*.md"
  - "spec/decisions/004-*.md"
  - "spec/decisions/005-*.md"
  - "spec/decisions/006-*.md"
  - "spec/decisions/index.yaml"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-001, ADR-EL-002, ADR-EL-003, ADR-EL-004, ADR-EL-005, ADR-EL-006]
evidence: []
ccr: CCR-EL-092
---

# T-M0-10a — Author ADR-EL-001…006 (Proposed)

> **Status:** `review` · **Size:** M · **Lane:** process · **Priority:** normal
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-10b](T-M0-10b-adrs-batch-b.md), [T-M0-11](T-M0-11-workspace-skeleton.md), [T-P0-01](../../P0-front-end/tasks/T-P0-01-tsir-schema.md)

## Goal

Six ADRs (001 idiom freeze, 002 workspace layout, 003 TS 7 checker front-end, 004 TSIR contract, 005 origin recognition, 006 type-valid input) exist in `spec/decisions/` with status **Proposed**, registered in `index.yaml`, following harness template T-5, with one CCR row for the batch **cited in each ADR's header** (so `check-ccr` finds a citation outside spec/README.md).

## Why

`spec/decisions/index.yaml` is empty (`entries: []`). The architecture change is the largest decision in the project's history and must enter the normative record before implementation (harness CC-P3: Proposed before implementation, Accepted on landing).

## Read first

- [decisions/README.md](../../../decisions/README.md) (titles and sources)
- `.harness/20-appendices/templates.md` T-5 and T-12
- `.harness/10-cross-cutting/change-control.md` CC-P3
- [../../../../.research/08-review.md](../../../../.research/08-review.md)
- [../../../../.research/10-c4-model.md §6](../../../../.research/10-c4-model.md)

## Deliverables

- `spec/decisions/001-grow-by-constructs-not-idioms.md`, `002-workspace-package-layout.md`, `003-ts7-checker-front-end.md`, `004-tsir-versioned-contract.md`, `005-recognize-by-declaration-origin.md`, `006-type-valid-input-only.md`
- `index.yaml` entries (`id`, `title`, `status: Proposed`, `file`)
- a CCR row

## Instructions

1. For each ADR: **title = the decision sentence** (from the catalogue). Context: the problem + evidence ids. Decision: concrete, with a type/code sample where it has a shape. Alternatives considered: at least two, each with the reason it lost (e.g. oxc/Rust for 002, from `.research/02`). Consequences: positive / negative / trade-off accepted.
2. Add the entries to `index.yaml` in the format of the other registries (look at `spec/components/index.yaml`).
3. Run the registry, link and CCR checks.

## Acceptance criteria

- [x] `node spec/scripts/check-registries.mjs` exits 0
- [x] `node spec/scripts/check-links.mjs` exits 0
- [x] `node spec/scripts/check-ccr.mjs` exits 0
- [x] every new ADR has `Status: Proposed` and at least two alternatives
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Nothing may cite a Proposed ADR as evidence of behaviour (template T-5 rule).
- ADR numbers are contiguous and are authored in order 001→017 across batches a/b/c (EL-PROC-01 §3). `check-registries` doesn't check gaps, so this rule is on you (review I6).

## Out of scope

- Flipping to Accepted (phase exits)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T07:18Z · codex-b · in-progress → review
- Did: authored ADR-EL-001 through ADR-EL-006 as Proposed using the catalogue's exact decision sentences; each records evidence-backed context, a concrete decision, three rejected alternatives, and positive/negative/trade-off consequences. Added six contiguous `spec/decisions/index.yaml` entries and CCR-EL-092 to the master Change History, with a citation in every ADR header.
- Acceptance: `node spec/scripts/check-registries.mjs` → exit 0 (`5 registries OK`); `node spec/scripts/check-links.mjs` → exit 0 (`96 active links OK`); `node spec/scripts/check-ccr.mjs` → exit 0 (`91 registered, 91 cited`); structural shell/Node check over `spec/decisions/00[1-6]-*.md` and `index.yaml` → exit 0 (six contiguous ADR IDs, all `Status: Proposed`, all cite CCR-EL-092, each has 3 alternatives); `pnpm check` → exit 0 (45 test files, 244 tests passed); `git diff --name-only main...HEAD` → only the six declared ADR files, `spec/decisions/index.yaml`, `spec/README.md`, and this task file. `node scripts/check-plan.mjs` is not applicable because T-M0-12 remains `todo` and the script does not exist. No Lean or generated code changed, so the Lean-axiom and generator-determinism clauses are not applicable; Proposed ADRs add no user-visible behavior requiring a regression test.
- Evidence: implementation commit `c3ea391c08dae71cca43f78d9f26cddf464ef5e8`; CCR-EL-092 in `spec/README.md`; ADR source links resolve to the plan and research evidence.
- Deviations: none.
- Open: T-M0-13 reserved CCR-EL-091 and concurrently appends to `spec/README.md`. On rebase, retain both Change History entries and bump the master revision/date once for the combined head, per PROTOCOL §8.
- Next: a different agent must re-run every acceptance command and `pnpm check`, inspect each ADR against T-5/CC-P3, rebase onto `main`, and resolve the append-only Change History as described above.

### 2026-09-26T07:22Z · codex-r · review → approved
- Did: independently reviewed the complete branch diff and all six ADRs against the catalogue, template T-5, and CC-P3. Confirmed exact decision-sentence titles, contiguous ADR-EL-001 through ADR-EL-006 registration, `Proposed` status, CCR-EL-092 citations, required context/decision/alternatives/consequences sections, and three reasoned alternatives per ADR. Confirmed scope is limited to the declared ADR batch, decision index, master change history, and task record; no Proposed ADR is used as evidence of shipped behavior.
- Acceptance: fresh review worktree: `node spec/scripts/check-registries.mjs` → exit 0 (`5 registries OK`); `node spec/scripts/check-links.mjs` → exit 0 (`96 active links OK`); `node spec/scripts/check-ccr.mjs` → exit 0 (`91 registered, 91 cited`); explicit structural checks across all six ADRs → exit 0; `git diff --check main...HEAD` → exit 0; `pnpm check` → exit 0 (45 test files, 244 tests passed).
- Evidence: reviewed implementation commit `c3ea391c08dae71cca43f78d9f26cddf464ef5e8`; six exact-title `Proposed` entries in `spec/decisions/index.yaml`; CCR-EL-092 in every ADR header and `spec/README.md`.
- Deviations: none.
- Open: rebase must retain concurrent CCR-EL-091 and CCR-EL-092 append-only history entries, with the master revision/date advanced once for the combined head.
- Next: rebase onto current `main`, resolve the concurrent master-history append, rerun all acceptance checks and `pnpm check`, then fast-forward merge under the main mutex and close the task/tracker records.
