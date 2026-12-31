---
id: T-P6-778
title: "A function that is made inside the assignment of a local it reads sees the new value: refused, not answered with the old one"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-31T11:36Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/lower/closure.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/test/a-closure-in-its-own-assignment.test.ts"
  - "packages/front/test/capture-read.test.ts"
  - "packages/front/test/fixtures/capture-read/input.ts"
  - "packages/front/test/fixtures/reads-across-foreign-code/input.ts"
  - "packages/translate/test/fixtures/function-value-in-place/input.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-781.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-781
---

# T-P6-778 — A function that is made inside the assignment of a local it reads sees the new value: refused, not answered with the old one

> **Filed 2026-12-31T11:36Z by obj-O9**, found while T-P6-312 was tested; the coordinator orders it before T-P6-312, and that it lands first and alone.

## Goal
No function that is a value sees another value of a local in Lean than in Node.

## Why
`let go = (m: number): number => 100; go = (m) => (m <= 0 ? 0 : 1 + go(m - 1)); return go(n)` answers 3 for 3 in Node. The emitted Lean calls the old `go`
and answers 101, and `verify` says PROVEN of `f 3 = 101` with no assumption that covers it. R-Capture (EL-COMP-007 §9, TSL-E302) refuses a function
whose local is assigned after the function is made, and takes "after" for "further down in the text". Here the function stands inside the assignment.

## Read first
- `packages/front/src/ownership/captures.ts`, `lateCapturedWrite`; `packages/front/src/lower/closure.ts`
- EL-COMP-007 §9, R-Capture

## Instructions
1. An assignment whose right side holds the function counts as one after it, however deep the function stands in it: a call, an object, a list, a conditional, `??=`, an assignment in an assignment, a destructuring.
2. Hold what else runs later and does not stand further down: a loop and the head of a `for`, an assignment in another function, `try` with `finally`.
3. The exception "it has already run" stays for the built-in callbacks that are known not to be kept. A function of the program may keep what it is handed: refuse. When unsure, refuse with TSL-E302.
4. Say whether `analyze` finds the example.

## Acceptance criteria
- [ ] each shape has a row with Node's answer: `npx vitest run packages/front/test/a-closure-in-its-own-assignment.test.ts` → exit 0, red before the change
- [ ] no recorded program and no declaration of the scored libraries is lost without being named here
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- `xs = xs.map((x) => x + xs.length)` is right today: the function has run before `xs` changes.

## Out of scope
- A model of a local that several functions share.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T11:36Z · obj-O9 · filed and claimed
- Branch `tsl/T-P6-778`, on main. Nobody had it: searched in the tasks and in what the open branches change in `captures.ts` and `closure.ts`.
