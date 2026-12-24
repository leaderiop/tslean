---
id: T-P6-105
title: "A library call through an optional chain on `T | null | undefined` (`x?.getTime()`, `x?.includes(s)`) emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf141-impl-T-P6-105
claimed_at: 2026-12-24T12:03Z
size: S
priority: normal
depends_on: [T-P6-97]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/fixtures/nilable-chain-calls/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-105 — a chain call on a value with both nils

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-97`, which met it in a probe. No narrowing is needed to reproduce it.

## Goal
`x?.f(…)`, for a library row `f` and an `x: T | null | undefined`, emits Lean that compiles and agrees with Node (either nil short-circuits to `undefined`), or is refused.

## Why
Measured on T-P6-97's branch, extracted with no diagnostic, emitted with no refusal and rejected by Lean ("`x` has type `Nilable JsDate.Cell` but is expected to have type `Option JsDate.Cell`"):

```ts
export function time(x: Date | null | undefined): number { return x?.getTime() ?? 0 }
export function has(x: string | null | undefined): boolean { return x?.includes("a") ?? false }
```

`emitOptionalChainCall` maps or matches the receiver as an `Option`, and the carrier is `TsLean.Nilable`. The field walk (`x?.length`) already reads it through `TsLean.Nilable.val?` (T-P6-56). The failure is loud, never a wrong value.

## Read first
- `emitOptionalChainCall` and its callers (the `libCall` and `extCall` cases) of `packages/translate/src/expr.ts` (hub), T-P6-56, T-BLT-12

## Instructions
1. Record the failures red through the real compiler, for a pure row, a fallible row and an external call.
2. Read the receiver through `TsLean.Nilable.val?`, as the field walk does, or refuse with a located code.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/nilable-chain-calls.test.ts` → exit 0: Node-vs-Lean rows with `null`, `undefined` and a present value, over a local, a field and a tuple member
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A chain whose own value would be `T | null | undefined` (refused since T-P6-56).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
