---
id: T-P6-312
title: "The report shows three assumptions a reader misses: a function argument that changes between calls, a caught stack overflow, and a module whose loading throws"
phase: P6
lane: evidence
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-311]
human_gate: null
touches:
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/test/assumptions-shown.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-312 — The report shows three assumptions a reader misses: a function argument that changes between calls, a caught stack overflow, and a module whose loading throws

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The summary of a function names the assumption its result depends on, where the reader sees it.

## Why
`f() - f()` around an `await` with a counter is 1 in Node and 0 in Lean under `a:function-input`, which only the full listing shows. Recursion inside `try … catch` answers in Node when the stack overflows (`a:realm.5`). A function of a module whose loading throws cannot be called at all, and nothing says so.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.1, second table
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/claims.ts`
- `packages/cli/src/commands/report.ts`

## Instructions
1. Print `a:function-input` in the summary of a function that calls an input more than once.
2. Record `a:realm.5` where a `catch` surrounds a call that can recurse.
3. Show the assumption about module loading (recorded by the assumption-text task) in the summary of each such function.

## Acceptance criteria
- [ ] each of the three programs of report section 2.1 shows its line in the text and in the JSON report
- [ ] `npx vitest run packages/cli/test/assumptions-shown.test.ts` → exit 0, red before the change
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
