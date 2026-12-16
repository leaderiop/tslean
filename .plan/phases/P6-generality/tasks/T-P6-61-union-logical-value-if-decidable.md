---
id: T-P6-61
title: "A statement or term `if` whose test is a fallible `&&`/`||` value over a union or number builds in Lean (`Decidable (match and_N ...)` failure)"
phase: P6
lane: translate
status: claimed
owner: wf89-impl-T-P6-61
claimed_at: 2026-12-16T02:45:14Z
size: S
priority: normal
depends_on: [T-P6-50]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/fixtures/union-logical-if-decidable/**"
kpis: []
adrs: []
evidence: []
---

# T-P6-61 — `if` over a fallible union `&&`/`||` value builds in Lean

## Goal
`if (x && (s || boomN(n)))` with `x: string | number` (both operands the same union, so the VALUE form is used) translates to Lean that builds and agrees with Node.

## Why
Found by the T-P6-50 reviewer (wf86-rev-T-P6-50; the observation is in T-P6-50's handoff). The problem is on main already, emitted the same with and without T-P6-50. The statement form `if (match and_N with ...)`, over a union bound with `let and_N ←`, fails in Lean with `Decidable (match and_N ...)`, so the whole module stops building. The admitted program does not build, which is a soundness-gate failure, not a silent wrong answer; still, any extracted module that contains such a function fails to verify.

## Read first
- `packages/translate/src/expr.ts`: `testDoc` and the `: Bool` ascription T-P6-50 added for the truthiness form.
- `packages/translate/src/stmt.ts`: the statement `if`.
- T-P6-50's task file and handoff (`.plan/phases/P6-generality/tasks/T-P6-50-mixed-logical-condition.md`).

## Deliverables
1. The statement and term `if` tests built by `testDoc` from a union or number value carry the same `: Bool` ascription as the truthiness form (the reviewer's fix direction), or the equivalent fix that makes the test `Decidable`.
2. Fixture rows: the reported shape, the `||` dual, nested, and a term `if` (conditional expression). Each builds in real Lean and agrees with Node on a grid of operand values that covers every union member and the throwing path.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/union-logical-if-decidable.test.ts` passes, with the Lean probe running; it fails on main.
- [ ] `pnpm check` exits 0 (merge train §9.1).

## Pitfalls
- Don't change the truthiness form T-P6-50 landed; its rows must stay byte-identical.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 orchestrator: filed
- Filed from the T-P6-50 reviewer's observation (wave 86).
