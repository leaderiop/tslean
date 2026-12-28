---
id: T-P6-410
title: "The cost of a program grows with the square or the cube of its length for chains of functions over an object and for many literals in one function, and a walk over calls overflows the stack"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-27T18:13Z
size: L
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/effects.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/declaration-order.test.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/refusal-closure.test.ts"
  - "packages/front/test/support/calls-made.ts"
  - "packages/front/test/support/node-stubs.d.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/dead-functions.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/test/initialiser-reach.test.ts"
  - "packages/translate/test/mutation-emit-program.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/open-function-locals.test.ts"
  - "packages/tsir/src/clock.ts"
  - "packages/tsir/src/graph.ts"
  - "packages/tsir/src/groups.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/walk.ts"
  - "packages/tsir/test/graph.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-410 — Long programs

> **Filed 2026-12-27T18:13Z under PROTOCOL §16** by obj-O7, on the coordinator's order, from the repair of T-P6-302 of 2026-12-27.

## Goal
The time of the front end and of the translator grows with the size of the program, and no walk of `packages/front`, `packages/tsir` or `packages/translate` has a depth that grows with the number of its declarations, statements, members or branches.

## Why
Processor time, on main and on the train of O5 alike:

| Program | sizes | `extractProgram` | `translate` |
| --- | --- | --- | --- |
| functions that hand an object on, callee first | 500 / 1000 / 2000 | 1.3 / 4.4 / 14.2 s | 0.2 / 0.4 / 0.9 s |
| functions that answer the object the next one answers, caller last | 500 / 1000 / 2000 | 1.1 / 3.3 / 15.9 s | 0.1 / 0.2 / 0.4 s |
| the same, caller first | 500 / 1000 / 2000 | 2.6 / 10.7 / 47.3 s | 0.1 / 0.2 / 0.4 s |
| a ring of functions over an object | 500 / 1000 / 2000 | 2.8 / 7.2 / 24.7 s | 0.3 / 0.5 / 1.1 s |
| function literals in one function | 200 / 400 / 800 | 1.2 / 3.3 / 10.8 s | 3.1 / 23.5 / 176.7 s |

8,000 functions `f<i>(n): void { return f<i+1>(n) }` end `translate` in a stack overflow (`components` in `packages/translate/src/program.ts`).

## Read first
- `packages/front/test/scale-sweep.test.ts`; `packages/front/test/foreign-calls-in-cycles.test.ts` (growth by counted reads).
- `packages/front/src/foreign-writes.ts#summary` and `#foreignOf`: a walk over calls without a stack.

## Instructions
1. Each quadratic and cubic cost above by its cause, in the profile; the result of the program does not change.
2. Every walk over calls, types that mention one another, statements, members or branches whose depth grows with the program: found by reading and by one generated program per shape.
3. The branch starts at the train of O5, which holds T-P6-302.

## Acceptance criteria
- [ ] Tests, red before, that fail in seconds: one generated program per shape (chain, ring, nesting, long lists of statements, members, branches, literals), growth by counted steps
- [ ] The table above measured again
- [ ] `node scripts/compare-outputs.mjs`: no program changed; `record-tsir.mjs --check` equal
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The depth of an expression that TypeScript itself cannot check.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T05:12Z · obj-O7 · head d9e283c51, tests and recordings alone
`function-uses-skipped`, `initialiser-reach` and `open-function-locals` read recorded programs, as `translate-front-free-guard` asks of every new test of the translator. Still open: the two long runs on the final head of the train.
