---
id: T-P6-172
title: "A constant whose initialiser narrows a union by a false predicate is emitted, and Lean rejects the module"
phase: P6
lane: translate
status: in-progress
owner: wf158-impl-T-P6-172
claimed_at: 2026-12-25T02:27Z
size: S
priority: normal
depends_on: [T-P6-161, T-P6-164]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/fixtures/narrowed-constant/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-172 — the reference run of a constant checks a narrowed read

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf156-rev-T-P6-164`.

## Goal
A constant whose initialiser reads a value a type predicate narrowed falsely is a located refusal (`TSL-E502`), as every other initialiser that leaves the model.

## Why
`Run.narrowed` (`packages/translate/src/model-run.ts`) checks only the nils and the `unknown` carrier. Each of these constants is emitted, and Lean rejects its `rfl`, so the whole module fails to elaborate (measured on T-P6-164's branch over 733466dd0). Loud, never a wrong value:

```ts
export type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string } | { readonly k: "c"; readonly n: number }
type A = Extract<Shape, { k: "a" }>
type NotB = Extract<Shape, { k: "a" | "c" }>
const isA = (u: Shape): u is A => u.k !== "a"
const isRest = (u: Shape): u is NotB => u.k !== "a"
export function one(u: Shape): A | null { return isA(u) ? u : null }
export function some(u: Shape): NotB | null { return isRest(u) ? u : null }
export const KO: A | null = one({ k: "b", s: "x" })
export const KS: NotB | null = some({ k: "b", s: "x" })
```

T-P6-161 added `Run.holds` for the elements of a `filter` and a `find`; a local, a field and an index read do not use it.

## Read first
- `Run.narrowed`, `Run.holds` and `ReferenceCall.claimed` in `packages/translate/src/model-run.ts`; `narrow`, `presentNarrowing` and `storedUnionTag` in `packages/translate/src/expr.ts`; T-P6-161, T-P6-164

## Instructions
1. Record the failures red through the real compiler: a local, a field, a tuple member and an array element, each narrowed to one variant, to some variants and to a kind of a union of primitive members.
2. Check the value read against the type the read is narrowed to, where the emission narrows it. A tag read of a narrowed value reads the stored tag and does not fail.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/narrowed-constant.test.ts` → exit 0, against the real Lean compiler, with constants whose predicate is true
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The narrowings the emission refuses.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
