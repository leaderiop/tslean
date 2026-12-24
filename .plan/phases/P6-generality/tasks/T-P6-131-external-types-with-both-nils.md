---
id: T-P6-131
title: "An external call whose type holds `T | null | undefined` (`m.get(k)` on a `Map<string, number | null>`, `xs.at(0)` on a `(number | null)[]`) is declared with `Option` and emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf142-impl-T-P6-131
claimed_at: 2026-12-24T14:13Z
size: S
priority: normal
depends_on: [T-P6-105]
human_gate: null
touches:
  - "packages/translate/src/externals.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/fixtures/nilable-externals/**"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-131 — an external's signature with both nils

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf141-rev-T-P6-105`, which met it in a review probe. No optional chain is needed to reproduce it, and it fails the same way without T-P6-105.

## Goal
An external call whose receiver, argument or result type holds `T | null | undefined` emits Lean that compiles, with the external declared on `TsLean.Nilable`, or is refused.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("has type `Option JsNum` but is expected to have type `Nilable JsNum`"; for `mget`, "`m` has type `JsMap (Nilable JsDate.Cell)` but is expected to have type `JsMap (Option ?m)`"):

```ts
export function plainAt(x: (number | null)[]): number | null | undefined { return x.at(0) }
export function plainGet(x: Map<string, number | null>): number | null | undefined { return x.get("a") }
export function mget(m: Map<string, Date | null | undefined>, k: string): number | undefined { return m.get(k)?.getTime() }
```

`generalisedType` of `packages/translate/src/externals.ts` spells every option `Option`, whatever its `none`; the values are `TsLean.Nilable` since T-P6-56. The failure is loud, never a wrong value.

## Read first
- `generalisedType` and `externalSignature` in `packages/translate/src/externals.ts`, T-P6-56, T-P6-105, T-BLT-12

## Instructions
1. Record the failures red through the real compiler, for a both-nils result, receiver element and argument.
2. Declare `none: "both"` as `TsLean.Nilable`. A chain whose own value holds both nils stays refused (T-P6-105).
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/nilable-externals.test.ts` → exit 0: the three probes, compiled by Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A facade row for `at` or `get` over `T | null` elements: they stay externals.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
