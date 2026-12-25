---
id: T-P6-155
title: "An element read out of a `void[]` tests as present: `ys[0] === undefined` is false in Lean and true in Node"
phase: P6
lane: translate
status: in-progress
owner: wf151-impl-T-P6-155
claimed_at: 2026-12-25T00:10Z
size: S
priority: critical-path
depends_on: [T-P6-138]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/void-element-reads.test.ts"
  - "packages/translate/test/fixtures/void-element-reads/**"
  - "packages/translate/test/void-discards-option-void.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-384
---

# T-P6-155 — a `void` element and the absent one are one value

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf146-rev-T-P6-138`.

## Goal
A value of type `void | undefined` read by the program has one absent value, or the read is refused with a located code. No wrong value.

## Why
Silent wrong values, extracted and emitted with no refusal, accepted by Lean. They do not depend on T-P6-138, whose diff leaves this emission unchanged:

```ts
export function voids(ys: void[]): number { const xs = [...ys]; const x = xs.pop(); return x === undefined ? xs.length : 9 }
export function voidIdx(ys: void[]): number { const x = ys[0]; return x === undefined ? 1 : 9 }
export function voidFind(ys: void[]): number { const x = ys.find((y) => y === undefined); return x === undefined ? 1 : 9 }
```

On `[undefined]` Node gives `0`, `1`, `1`; the emitted Lean gives `9`, `9`, `9`. The elements are `List Unit`, the read has the TSIR type option of `void` (`Option Unit`), and an element `some ()` is not `isNone`. Over `undefined[]` the type of the read is `undefined` and the value agrees with Node.

## Read first
- `mapType` in `packages/front/src/types/map-type.ts` (`void`), `joinTaken` in `packages/translate/src/expr.ts` (T-P6-138), T-FLOW-28 (`void | undefined` into `void`), T-BLT-15 (no nested option)

## Instructions
1. Record the wrong values red through the real compiler: `pop`, an index, `find`, `at`, a `Map` value, and the result of `cb?.()` for a `void` callback compared with `undefined`.
2. Prefer the one place where the type is made (a `void` beside `undefined` is one absent value) to a rule for each read; if that costs the accepted `cb?.()` shapes of T-FLOW-28, refuse the observation of the value instead.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/void-element-reads.test.ts` → exit 0: Node against the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- `void | T` for another `T` (refused, `TSL-E103`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
