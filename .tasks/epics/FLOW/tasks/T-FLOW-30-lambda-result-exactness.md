---
id: T-FLOW-30
title: "Exactness judges a lambda's returned values at a widening function site (a fresh exact literal returned by a map/flatMap callback is accepted)"
phase: FLOW
lane: front
status: in-progress
owner: wf3-impl-T-FLOW-30
claimed_at: "2026-11-29T13:27:04Z"
size: M
priority: normal
depends_on: [T-FLOW-21, T-CHK-25, T-BLT-24]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.24]
fulfils: []
relates: [T-FLOW-21, T-FLOW-04, T-FLOW-05]
---

# T-FLOW-30 — a lambda is judged by what it returns

> **Filed 2026-10-11 under PROTOCOL §6.5** (`[impl-flow21]`) from the T-FLOW-21 implementation. Pre-existing on main (the `map` case), sound (a refusal), a completeness gap. Ordered after T-FLOW-21 (same files, V8).

## Goal
A callback whose RETURNED values are exact (a fresh object literal, a spread over an exact base, an exact local) and which lands in a function type whose result is wider than the callback's own (`rs.map<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))`, `rs.flatMap<NotedRule>((r) => [{ condition: r.condition, effect: r.effect }])`) is accepted, because the translation fills the absent optional field with `none` and no excess own key can supply it. Today the widening check at the lambda's function site (`missingOnWidening` reaches `(result).note`) asks `flowExact` about the LAMBDA expression, which is never exact (`flowExact`'s default case), so every widening through a callback result is refused, exact or not.

## Why
Reproduced 2026-10-11 on the T-FLOW-21 branch (`extractProgram` over `packages/front/test/fixtures/ownership-exact/input.ts`): `fmMapExact` (`rs.map<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))`) and `fmExactNoted` (the `flatMap` analogue) are refused TSL-E305 "widening of a lambda expression to (Rule, number, Rule[]) => NotedRule reads `(result).note` ..."; `fmMapWiden` (`(r) => r`) must stay refused (a `Rule` parameter value may carry a `note`). The refusal is sound. It is also the only way to land an exact record in a wider element through a library callback: the workaround is a named function returning `NotedRule`.

## Findings addressed
- **C01.24** (new, `.tasks/FINDINGS.md`): closed by judging the lambda's returned values.

## Decision
- **D-02 Decision 6 / R-Exact:** exactness is a property of the value that lands in a place. For a lambda landing at a `fn` site, the values that reach the callback's result are its returns (an expression body, each `return` of a block body); the result slot's target is the calling type's result. The verdict for each returned value is the existing `flowExact` over it, with the result target (for `flatMap`, the array arm's element, or the element itself).

## Read first
- `packages/front/src/ownership/exact.ts`: the site loop (`missingOnWidening` then `flowExact(site.value, ...)`), `flowExact`'s kind switch, `identitySources` (a lambda is not followed today); `packages/tsir/src/builtins/flow-facts.ts` (`flattenedResult`, T-FLOW-21: the calling type of a `flatMap` callback).
- T-FLOW-21 handoff (the fixtures `fmMapExact`, `fmExactNoted`, `fmMapWiden`, `fmArray`).

## Deliverables
- A `lambda` case in `flowExact` (or in the site loop) that is exact only when every returned value is exact at the corresponding part of the target `fn`'s result, including the `path` (`(result).[]`) for an array result; a block body judged over all its returns; a lambda that returns a parameter, a field read, a call to a library or an unknown origin stays refused.
- Fixtures and rows in `ownership-exact.test.ts`: the two accepted shapes above (extracted, and the translator output agrees with Node on a record with and without `note`), the controls that stay refused (`(r) => r`, `(r) => ({ ...r })` into a wider record, a block body with one inexact return, a conditional with one inexact arm).

## Instructions
1. Reproduce; red first.
2. Implement; mutations (judge only the first return, judge the body not the returns, accept any lambda, drop the array path): each fails a named test.
3. `ownership-exact.test.ts`, translate flow tests, five generators `--check`, census `cmp` against clean main.

## Tests replaced (deleted / moved)
- **New at the interface:** the accepted shapes and the stay-refused controls.
- **Deleted:** none. **Kept unchanged:** T-FLOW-21's refusals `fmArray`, `fmOthers`, `fmElement`, `fmMapWiden`.

## Acceptance criteria
- [ ] `fmMapExact` and `fmExactNoted` are extracted and translated; Node and real Lean agree on records with and without `note`.
- [ ] The stay-refused controls are still TSL-E305.
- [ ] Mutations as in step 2 each fail a named test.
- [ ] Cheap gate and generators `--check` exit 0; census `cmp` identical or every change justified per declaration.

## Pitfalls
- A lambda parameter is an unknown origin: `(r) => r` is never exact. A callback that returns a value it read from a captured array is refused for the same reason.
- Do not edit `packages/translate/**`: the conversion of the callback result already fills `none` (`etaFunction`).

## Out of scope
- Callbacks that are not lambdas (a named function reference lands as its declared type).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-FLOW-30-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.
- Plan edge added by claude-orchestrator: depends_on T-BLT-24 (V8: both touch packages/front/test/ownership-exact.test.ts; T-BLT-24 changes the expected code of nrExtSetConstructor).
