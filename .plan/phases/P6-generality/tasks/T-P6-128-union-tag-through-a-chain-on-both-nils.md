---
id: T-P6-128
title: "The tag of a union read through `?.` on `U | null | undefined` (`u?._tag`) emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf143-impl-T-P6-128
claimed_at: 2026-12-24T17:51Z
size: S
priority: normal
depends_on: [T-P6-105]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/nilable-chain-tag.test.ts"
  - "packages/translate/test/fixtures/nilable-chain-tag/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-128 — the tag of a union with both nils

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf141-impl-T-P6-105`, which met it in a probe.

## Goal
`u?._tag`, for a tagged union `U` and a `u: U | null | undefined`, emits Lean that compiles and agrees with Node: `undefined` for either nil, the tag otherwise.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("`u` has type `Nilable Union_U` but is expected to have type `Option Union_U`"):

```ts
export type U = { _tag: "A"; readonly a: number } | { _tag: "B"; readonly b: string }
export function tagIt(u: U | null | undefined): "A" | "B" | undefined { return u?._tag }
```

The `field` case maps `tsTag` over the receiver before the field walk that reads a `TsLean.Nilable` through `val?` (T-P6-56). `U | undefined` is right. The failure is loud, never a wrong value.

## Read first
- `optionTagUnion` and its uses in `packages/translate/src/expr.ts` (hub: the `field` case and the equality case), `chainOption` (T-P6-105), T-P2-81, T-P6-56

## Instructions
1. Record the failure red through the real compiler.
2. Read the receiver through `chainOption` at the `field` case, and check the equality uses (`u?._tag === "A"`, a `switch`).
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/nilable-chain-tag.test.ts` → exit 0: Node-vs-Lean rows with each nil and a present value
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A field of a variant read through `?.` (refused until the value is narrowed).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
