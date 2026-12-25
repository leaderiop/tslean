---
id: T-P6-174
title: "A destructuring or for-of target stores a constant into a fresh container unseen, so a write through it changes a constant the model keeps"
phase: P6
lane: front
status: in-progress
owner: wf160-impl-T-P6-174
claimed_at: 2026-12-25T04:03Z
size: S
priority: critical-path
depends_on: [T-TRK-58]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/translate/test/fresh-container-targets.test.ts"
  - "packages/translate/test/fixtures/fresh-container-targets/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-174 — an element that is a destructuring or for-of target is a store

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-impl-T-P6-170`, found while probing the witness of T-P6-170.

## Goal
The module-state scan counts every form that stores into an element of a fresh container, not only `c[k] = v`.

## Why
A wrong value, not a refusal. On `main` `62bd1a1b7` and on the branch of T-TRK-58 (`1c3be08ff`, where it was run):

```ts
const F: { A: number } = { A: 1 }
{ const o = { x: { A: 0 } }; [o["x"]] = [F]; o["x"].A = 90 }
export const f = (n: number): number => F.A + n
```

`F` and `f` are extracted; Node answers 90 for `f(0)`, the model reads the initializer, 1. The same holds for `({ y: o["x"] } = { y: F })` and `for (o["x"] of [F]) {}`.

`containerUse` takes an element access of the container for a read unless it is the left side of a binary assignment. In a pattern or a for-of head its parent is something else, so the stored constant is not seen and the container still counts as fresh.

T-P6-170 is the neighbouring case (what a new program object holds); it is delivered in T-TRK-58, with its rows in `container-reads.test.ts`, and does not touch this function.

## Read first
- `containerUse`, `freshContents`, `writesTarget` in `packages/front/src/lower/module-init.ts`

## Instructions
1. Record the three witnesses above red: extracted, Node 90.
2. An element access that is an assignment target in any other form than `c[k] = v` (array and object pattern, with or without a default, rest element, for-of and for-in head, a target wrapped in parentheses, `!` or `as`) makes the container not fresh.
3. Controls that are refused today and stay so: `c["push"](F)`, a method of the literal that stores through `this`, a callback that stores through its array argument.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/fresh-container-targets.test.ts packages/translate/test/module-statements.test.ts packages/translate/test/container-reads.test.ts` → exit 0; the witnesses are refused, a read `c[k]` and a store `c[k] = {…}` stay accepted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- What a new program object holds (T-P6-170).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
