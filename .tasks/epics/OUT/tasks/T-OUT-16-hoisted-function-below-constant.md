---
id: T-OUT-16
title: "A constant that calls a hoisted `function` declared below it is refused although JavaScript runs it"
phase: OUT
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-OUT-15, T-OUT-18]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - "packages/translate/test/fixtures/constant-initialiser-16/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.13]
fulfils: []
relates: [T-OUT-15, T-OUT-13]
---

# T-OUT-16 — A constant that calls a hoisted `function` declared below it is refused although JavaScript runs it

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-15 implementation (`[impl-out15]`). Coverage, not soundness: the refusal below is conservative and located.

## Goal
`export const X = later(1); export function later(n) {{ return n + 1 }}` (valid JavaScript: a function declaration is hoisted) elaborates and agrees with Node, while `const later = (n) => n + 1` declared below stays refused (temporal dead zone).

## Why
T-OUT-15 refuses a constant whose initialiser reaches a same-module declaration that starts after it, because the TSIR does not tell a hoisted `function` declaration from an arrow `const` (both are `functions` with a span): `refused/HOISTED` in `constant-calls-function`. The front end knows the syntax kind; the fact has to reach the translator (a TSIR field, or the span's first token) or stay refused with the detail it has.

## Findings addressed
- **C10.13**: closed by Deliverables.

## Decision
- **D-05:** the choice is the implementer's, recorded in the handoff.

## Read first
- `packages/translate/src/funs.ts#evaluationBlocker`, `#emitConstant`; the handoff of T-OUT-15; `packages/translate/test/constant-calls-function.test.ts`.

## Deliverables
1. Decide (D-05, implementer): carry a `hoisted` fact from the front end into `TsirFunction` (a schema change: full `pnpm check`, goldens regenerated in D-11 order) or record that a constant calling a below-declared function stays refused. 2. If carried: `evaluationBlocker` skips the declared-after rule for a hoisted callee (and for the callees it reaches that are hoisted); `late-function` stays refused. 3. Test: Node vs real Lean for the hoisted and the arrow variants.

## Acceptance criteria
- [ ] The new test passes against real Lean and Node: `pnpm exec vitest run packages/translate/test/constant-initialiser-16.test.ts`.
- [ ] Mutation proof, KILLED/SURVIVED, at least 10.
- [ ] Corpus and TSIR goldens byte-identical or each change justified.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A constant is evaluated once at module load, in source order: a value Lean holds must be the value Node computes, or the refusal stays.

## Out of scope
- The order of constants and functions (T-OUT-13); the rule of T-OUT-15 for throwers, recursion, `while` loops and externals.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
