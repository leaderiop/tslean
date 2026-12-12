---
id: T-P2-110
title: "A module-level constant named like a type alias (`export type T = { … }` beside `export const T = 3`) is refused TSL-E305: its value flows into the alias's record"
phase: P2
lane: front
status: in-progress
owner: wf53-impl-T-P2-110
claimed_at: 2026-12-12T11:52:28Z
size: S
priority: normal
depends_on: [T-P2-78]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/constant-alias-name.test.ts"
  - "packages/front/test/fixtures/constant-alias-name/**"
  - "packages/translate/test/constant-alias-name.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P2-110 — A module constant named like a type alias takes the alias's type

## Goal

The TSIR type of a module-level constant never depends on a type alias that shares its name: `export const T = 3` beside `export type T = { readonly q: number }` is a `num` constant, extracted, and the functions that read it are extracted.

## Why

Found by T-P2-78 (wf37-impl-T-P2-78, 2026-12-03) while probing the value side of the alias-name lookup, reproduced on the T-P2-78 branch:

```ts
export type T = { readonly q: number }
export const T = 3
export const useT = (n: number): number => n + T
```

`T` (the constant) is refused TSL-E305 (`structural flow of a lit expression into RecordQ-…: the value there is a number, not an object record`), and `useT` TSL-E217 (it reads the refused constant). TypeScript accepts the program (a type and a value may share a name). T-P2-78 made `mapType`'s reference-site text lookup apply only at a type reference or at the name of a type alias or interface declaration, which fixed the same collision for parameters and locals (`const T = n * 2` inside a function), but the module constant is refused the same way with or without that change: its declared type reaches the alias by another path (cause not located; candidates: the constant's declared type taken from a node or symbol that resolves in the type meaning of `T`, or the merged symbol `T`'s type symbol keying `caches(ctx).ids`/`aliases`).

## Read first

- `packages/front/src/types.ts` `mapType`: the `typeName` (type symbol name) lookups at the top, and `namesAType` (T-P2-78).
- The constant lowering in `packages/front/src/lower/module.ts` (where a module constant's type is mapped).

## Deliverables

- The path that types the constant through the alias, fixed so that a value's type comes from the checker's value-meaning type.
- A test: the probe above is extracted (`T` a `num` constant, `useT` extracted) and agrees with Node in real Lean.

## Instructions

1. Test first (red): the probe above.
2. Locate the path (instrument `mapType` at the constant's site); fix it without changing what a type reference to `T` maps to.
3. `gen-tsir-goldens --check` and `gen-corpus-lean --check` stay byte-identical, or justify every change.

## Acceptance criteria

- [ ] the probe is extracted and agrees with Node in real Lean — `pnpm vitest run packages/front/test/constant-alias-name.test.ts`
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `scripts/gen-corpus-lean.mjs --check` → 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A Schema constant `X` beside `type X = typeof X.Type` (T-P1-17) is the legitimate same-name pair; its tests (`checker-string-fidelity`, `synthesized-names`, `union-capability` schema fixtures) must not change.

## Out of scope

- Literals, parameters and locals named like an alias (T-P2-78).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-03 · wf37-impl-T-P2-78 · created
- Probe: `.tmp/probe2/input.ts` in the T-P2-78 worktree (scratch); same refusal with and without the T-P2-78 change.
