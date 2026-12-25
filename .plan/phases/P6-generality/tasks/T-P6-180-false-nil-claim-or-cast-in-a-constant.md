---
id: T-P6-180
title: "A constant whose initialiser casts a union to a member it is not, or claims a nil of a present value, is emitted and Lean rejects the module"
phase: P6
lane: translate
status: in-progress
owner: wf164-impl-T-P6-180
claimed_at: 2026-12-25T05:12Z
size: S
priority: normal
depends_on: [T-P6-172]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/claimed-nil-constant.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/fixtures/claimed-nil-constant/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-180 — the reference run of a constant checks a cast and a claimed nil

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-impl-T-P6-172`.

## Goal
A constant whose initialiser holds a false cast of a union, or a false claim to a nil, is a located refusal (`TSL-E502`).

## Why
T-P6-172 checks a read narrowed to a variant, to some variants or to a kind. Two more narrowings of the emission can fail. Each constant below is emitted and Lean rejects its `rfl`, so the whole module fails to elaborate (measured on T-P6-172's branch). Loud, never a wrong value:

```ts
type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string }
type A = Extract<Shape, { k: "a" }>
function castA(u: Shape): A { return u as A }
function castStr(x: string | number | boolean): string { return x as string }
const isNull = (x: string | null): x is null => x !== ""
function nil(x: string | null): null { return isNull(x) ? x : null }
export const KA = castA({ k: "b", s: "x" })
export const KS = castStr(1)
export const KN = nil("q")
```

- The cast: `Run.ev`, form `assumeCast`, checks only an absent value (`convert.ts#projection` and `typeofNarrowing` fail on another member).
- The nil: `Run.claims` lets every read narrowed to a nil through, because the emission passes the held option on where it lands at the declared option (`expr.ts#heldNilLands`) and checks it elsewhere (`narrowedNil`). Telling them apart needs the flow site of the read, which `checkConstant` does not receive.

## Read first
- `Run.claims` and the `assumeCast` form in `packages/translate/src/model-run.ts`; `heldNilLands` and `narrowedNil` in `packages/translate/src/expr.ts`; `emitConstant` in `packages/translate/src/funs.ts`; T-P6-133, T-P6-172

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/claimed-nil-constant.test.ts` → exit 0, against the real Lean compiler: without the reference run Lean rejects exactly the refused constants, and a nil claim that lands at the declared option stays emitted
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The value the emission gives in a function: it already fails the model.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
