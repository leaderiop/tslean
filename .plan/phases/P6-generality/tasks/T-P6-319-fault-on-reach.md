---
id: T-P6-319
title: "An unsupported expression refuses its whole function, where only the runs that reach it are unknown"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-318, T-P6-317, T-P6-316, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/lower/expr/lower.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/front/test/fault-on-reach.test.ts"
  - "packages/front/test/fixtures/fault-on-reach/**"
  - "packages/translate/test/fault-on-reach.test.ts"
  - "packages/translate/test/fixtures/fault-on-reach/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-319 — An unsupported expression refuses its whole function, where only the runs that reach it are unknown

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A function with an unsupported expression can be translated with a fault at that place, and is reported as L1 partial.

## Why
80 to 106 of the 199 refused values would become partial, with a median of one hole (estimate). Kani does this. It never makes a claim about a run that reaches the hole.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.10
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/tsir/src/schema.ts`
- `packages/tsir/src/version.ts`
- `packages/tsir/src/value.ts`
- `packages/front/src/lower/expr.ts`
- `packages/front/src/lower/stmt.ts`

## Instructions
1. Add an `unsupported` fault to the TSIR with the diagnostic it stands for. Lower to it only where the refusal is local to an expression or a statement: a refusal about aliasing, module state or a type of the signature stays a refusal, because it says something about the other runs too. Write that list down first.
2. Evaluation order is kept: what runs before the hole still runs.
3. The report shows partial functions on their own line, and the score does not count them.

## Acceptance criteria
- [ ] a function with an unsupported branch has a theorem about the other branch, and none about the branch itself
- [ ] `verify` never lists such a function as modelled
- [ ] `npx vitest run packages/front/test/fault-on-reach.test.ts packages/translate/test/fault-on-reach.test.ts` → exit 0, red before the change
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

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/emit.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lower.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
