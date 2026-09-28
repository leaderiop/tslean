---
id: T-P0-16
title: "BDD scenarios for `ts-lean extract`"
phase: P0
lane: front
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-28T00:10:57Z
size: S
priority: normal
depends_on: [T-P0-12]
human_gate: null
touches:
  - "features/ts_lean_extract.feature"
  - "features/ts_lean_extract.steps.test.ts"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
---

# T-P0-16 — BDD scenarios for `ts-lean extract`

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-12](T-P0-12-cli-extract.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md), [T-P0-22](T-P0-22-p0-normative.md)

## Goal

Gherkin scenarios cover the extract contract: a clean project extracts (exit 0); an ill-typed file is refused with TSL-E001 at the right line; a missing `strict` option refuses the project (exit 2); a renamed Effect import is recognized by origin.

## Why

Per-change checklist: new user-visible behaviour needs a scenario tagged `@REQ-EL-NNN` with the five anchors (EL-COUNCIL-04-BDD §3).

## Read first

- `features/*.feature` and `*.steps.test.ts` (the repo's @effect-cucumber style)
- `spec/traceability.md` §5 (REQ tags)

## Deliverables

- the feature file + steps + new REQ-EL ids in traceability + a CCR row

## Instructions

1. Allocate the next REQ-EL numbers per EL-PROC-01 §3.
2. Steps invoke the CLI as a child process on temp projects.

## Acceptance criteria

- [ ] `pnpm vitest run features/ts_lean_extract.steps.test.ts` passes
- [ ] spec gates exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- vitest runs with `isolate: false`, so clean up temp dirs per scenario.

## Out of scope

- Scenarios for translate/verify (P2)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T02:30Z · omp-lean-p1-04 · in-progress → review
- Did: `features/ts_lean_extract.feature` — REQ-EL-011, four scenarios pinning the extract CLI contract (BDD-S37..S40): clean extract → exit 0 + stable summary line + `program.tsir.json`; renamed `Effect as E` import → recognized through origin (reaches the registered gen block owner — no TSL-E251/E213 — refusing later in the gen lowering); ill-typed project and missing-strict project → the contract legs (exit 2 + located TSL-E001/TSL-E002) are RECORDED as GAP-EXTRACT-PROJECT-ERRORS (2026-09-28, VAL-P7 precedent): the scenarios pin today's behavior (exit 0, no refusal claim) so the flip is loud when project errors propagate. `features/step-definitions/ExtractSteps.ts` — steps invoke the real CLI as a child process on per-scenario temp projects created INSIDE the repo tree (so `effect` resolves and the origin resolver sees the real package layout); temp dirs never outlive their scenario (try/finally, isolate:false-safe). `features/ts_lean_extract.steps.test.ts` — the @effect-cucumber runner. `spec/traceability.md` — REQ-EL-011 row (§5). `spec/README.md` 1.129 — registration + gap record.
- Acceptance: `pnpm vitest run features/ts_lean_extract.steps.test.ts` → 5 passed (4 scenarios + runner-level assertions); spec gates exit 0 (`check-registries`, `check-links`, `check-plan` all green); `pnpm check` → exit 0 (512 tests; 26 merge-gate rows / 13 check-step modules agree; axiom gates clean); temp-dir leak check → 0 leftovers.
- Evidence: branch `tsl/T-P0-16-bdd-scenarios`; REQ-EL-011 allocated contiguously after REQ-EL-010 per EL-PROC-01 §3 (001–010 seeded).
- Deviations: two of the task Goal's four contract legs are not reachable through today's CLI: `extractProgram` ignores the front loader's project errors (`loaded.errors` TSL-E001/E002), so ill-typed and missing-strict projects currently exit 0. Scenarios S38/S39 pin today's behavior with `@gap:extract-project-errors` tags + dated feature comments instead of failing the suite; a one-seam front change (propagate `loaded.errors` → CLI exit 2 + diagnostics) flips them to the contract and the scenarios break loudly by design. The origin-recognition scenario pins the strongest CLI-observable signal available (E251/E213-free refusal of the renamed callee): outcome-level refusal codes (TSL-E101) are not printed by the CLI (T-P0-12 prints program.diagnostics only) — a candidate CLI improvement, not in this task's touches.
- Open: GAP-EXTRACT-PROJECT-ERRORS needs a small front task (propagate `loaded.errors` in `extractProgram`; the CLI already maps exit 2) — recommend Main registers it so P0-EXIT can cite the full extract contract. Renamed-import origin recognition is verified to the block-owner boundary only; full verification lands when gen lowering stops refusing (E101) — visible to whichever task fixes that.
- Next: T-P0-13/T-P0-14 (queued behind M006's T-P0-19).
