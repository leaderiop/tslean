---
id: T-OUT-21
title: "A function with about a hundred sequential statements fails to elaborate in Lean (maximum recursion depth at its own def)"
phase: OUT
lane: translate
status: in-progress
owner: wf3-impl-T-OUT-21
claimed_at: "2026-11-29T15:01:42Z"
size: M
priority: normal
depends_on: [T-OUT-17, T-OUT-16, T-OUT-19, T-OUT-20]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/long-function-body.test.ts"
  - "packages/translate/test/fixtures/long-function-body/**"
  - "vitest.config.ts"
  - "packages/cli/test/scale-bound.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.18]
fulfils: []
relates: [T-OUT-17, T-OUT-15]
---

# T-OUT-21 — A long function body is a Lean elaboration error at the function

> **Filed 2026-10-11 under PROTOCOL 6.5** from the T-OUT-17 implementation (`[impl-out17]`). Coverage, loud: no value is invented.

## Goal
A function whose body holds about a hundred sequential `let`/assignment statements (a straight line of `s = s + 1`, 100 of them) elaborates in Lean, or is refused TSL-E5xx located, instead of failing the whole module with `maximum recursion depth has been reached` at the `def` of the function.

## Why
Measured by T-OUT-17 with real Lean (`depth3` probes): `def line100` (100 statements `s = s + 1`) and the longer ones fail at their own definition, independent of any constant that calls them; 50 statements elaborate. The same depth limit that T-OUT-17 turns into a located refusal for constants (`model-run.ts`, DEPTH_BUDGET) applies to the elaboration of the nested `do` binds of a function. Nothing refuses the function today.

## Findings addressed
- **C10.18**: closed by Deliverables.

## Decision
- **D-05:** the choice (a static statement-count refusal, or splitting the `do` block) is the implementer's, recorded in the handoff.

## Deliverables
1. Probe real Lean with straight-line bodies of 50, 75, 100, 200 statements and nested blocks. 2. Choose and implement. 3. Test: Node vs real Lean; the failing form is located.

## Acceptance criteria
- [ ] The new test passes against real Lean and Node.
- [ ] Mutation proof, KILLED/SURVIVED, at least 10.
- [ ] Corpus and TSIR goldens byte-identical or each change justified.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A refusal must not trade a loud Lean error for a silent wrong value.

## Out of scope
- Constants (T-OUT-17).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
