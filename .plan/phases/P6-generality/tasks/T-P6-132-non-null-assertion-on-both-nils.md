---
id: T-P6-132
title: "A non-null assertion on a `T | null | undefined` (`x!`, `m.get(k)!`, `x as T`) emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf147-impl-T-P6-132
claimed_at: 2026-12-24T21:22Z
size: S
priority: normal
depends_on: [T-P6-131]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/nilable-assertions.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/fixtures/nilable-assertions/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-132 — the assertion that removes both nils

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-impl-T-P6-131`, which met it in a probe. No external is needed to reproduce it.

## Goal
`x!` and `x as T` on a `T | null | undefined` read the payload, with a model failure at either nil, as they do on a value with one nil.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean ("Invalid field `getDM`: The environment does not contain `TsLean.Nilable.getDM`"):

```ts
export function bangVar(x: number | null | undefined): number { return x! }
export function bangCall(x: number | null | undefined): number { return give(x)! + 1 } // give returns its argument
export function bangGet(m: Map<string, number | null>, k: string): number { return m.get(k)! }
```

`conversion` of `packages/translate/src/convert.ts` plans an `unwrap` for any option, and `applyConversion` binds it through `getDM`, which only `Option` has; the value is `TsLean.Nilable` since T-P6-56. The failure is loud, never a wrong value.

## Read first
- `conversion` and `applyConversion` in `packages/translate/src/convert.ts`, T-FLOW-16, T-P6-56, T-P6-131

## Instructions
1. Record the failures red through the real compiler, for `x!` and for `x as T`, on a parameter, a program call and an external call.
2. Unwrap a `none: "both"` value through `TsLean.Nilable.val?`, also where a projection to a union arm or member follows.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/nilable-assertions.test.ts` → exit 0: Node-vs-Lean rows with a present value, and a model failure at each nil
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- An assertion that removes one nil only (`x as T | null`): it is refused (TSL-E512).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
