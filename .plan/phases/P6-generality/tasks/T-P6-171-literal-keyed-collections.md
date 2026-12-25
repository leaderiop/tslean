---
id: T-P6-171
title: "The elements of a `Set<1>` or `Set<true>` and the keys of a `Map<1, V>` are read as strings, so they are silently missing"
phase: P6
lane: translate
status: in-progress
owner: wf158-impl-T-P6-171
claimed_at: 2026-12-25T03:09Z
size: S
priority: critical-path
depends_on: [T-P6-168]
human_gate: null
touches:
  - "packages/translate/src/facade.ts"
  - "packages/translate/test/literal-keyed-collections.test.ts"
  - "packages/translate/test/mutation-emit-facade.test.ts"
  - "packages/translate/test/fixtures/literal-keyed-collections/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-171 — sets and maps keyed by one number or boolean literal

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf157-impl-T-P6-168`.

## Goal
A set of one number or boolean literal, and a map keyed by one, read their elements with the `JsKey` constructor that holds them.

## Why
`setKey` (`packages/translate/src/facade.ts`) answers `JsKey.num` for `num`, `JsKey.bool` for `bool` and `JsKey.str` for every other type, so also for the literal types `1` and `true`. Lean accepts these; each `#eval`ed to `0` on a collection of one element (main at 9983c69cc), where Node answers `1`:

```ts
export function lit1(s: ReadonlySet<1>): number { const xs = [...s]; return xs.length }
export function litT(s: ReadonlySet<true>): number { const xs = [...s]; return xs.length }
export function mlit(m: ReadonlyMap<1, number>): number { let n = 0; for (const x of m) n++; return n }
```

T-P6-168 refuses the element types no constructor holds; a literal's is held, so it is to be modelled, not refused. `Set<1 | 2>` maps to a set of `number` and is right.

## Read first
- `setKey` and its callers in `packages/translate/src/{facade,builders,expr}.ts`; `isMapKey` in `packages/front/src/types/naming.ts`; `keyFormOf` in `packages/tsir/src/value.ts`

## Instructions
1. Record the failures red against Node.
2. Answer the constructor of the literal's kind in `setKey`. Check `has`, `add` and the constructors on such a set too: `s.has(1)` over a `Set<1>` is an opaque external today.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/literal-keyed-collections.test.ts` → exit 0, each row run in Node and `#guard`ed on the emitted Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Element types no `JsKey` constructor holds (T-P6-168).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
