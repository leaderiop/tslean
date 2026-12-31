---
id: T-P6-318
title: "The report gives each declaration a level from L0 to L5 and names every opaque built-in its result rests on"
phase: P6
lane: evidence
status: claimed
owner: obj-O9
claimed_at: 2026-12-31T08:12Z
size: M
priority: critical-path
depends_on: [T-P6-314]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/tsl-c3.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/cli/test/declaration-levels.test.ts"
  - "spec/components/013-tsl-report.md"
  - "docs/cli.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-318 — The report gives each declaration a level from L0 to L5 and names every opaque built-in its result rests on

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A reader sees for each declaration: seen, partial, modelled, tested, safe or proved, and what stops the next level.

## Why
An external Lean knows nothing about and a modelled function look the same today (821 of 940 catalogue rows have no form). SPARK publishes five levels, each a separate claim.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.10
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/claims.ts`
- `packages/cli/src/tsl-c3.ts`
- `packages/cli/src/commands/verify.ts`
- `packages/tsir/src/builtins/catalogue.ts`

## Instructions
1. L0 seen, with a reason for each refusal. L1 partial: a fault on reach or a hole. L2 modelled: no hole, and no answer that rests on an opaque built-in. L3 tested against Node with no difference. L4 proved never to fault for the stated inputs. L5 at least one theorem somebody asked for.
2. L2 needs the flow of opaque results: a function that calls an opaque built-in and returns something that depends on it is not L2. Name the built-in and the line.
3. A level is never read as a higher one: partial results are never in the score (decision D6).

## Acceptance criteria
- [ ] each level has a fixture, and one where the next level fails
- [ ] the 11 functions of std-semver and tempo that rest on opaque built-ins are not L2
- [ ] `npx vitest run packages/cli/test/declaration-levels.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T08:12Z · obj-O9 · claimed
- Branch `tsl/T-P6-318`, on main, on the coordinator's order. Nothing of it was on main or on a branch. First a count of the levels over the scored libraries, then `touches`.
