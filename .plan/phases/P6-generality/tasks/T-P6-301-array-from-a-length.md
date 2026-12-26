---
id: T-P6-301
title: "`Array.from<number>({ length: n })` is believed to hold numbers: a `typeof` test on its elements folds to true, and Node has `undefined` there"
phase: P6
lane: front
status: in-progress
owner: wf193-impl-T-P6-301
claimed_at: 2026-12-26T11:22Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/test/claimed-element-types.test.ts"
  - "packages/front/test/fixtures/claimed-element-types/**"
  - "packages/front/test/regex-match-all.test.ts"
  - "packages/translate/test/claimed-element-types.test.ts"
  - "packages/translate/test/fixtures/claimed-element-types/**"
  - "packages/translate/test/fixtures/container-of-a-claimed-record/input.ts"
  - "packages/translate/test/fixtures/container-of-a-claimed-record/refused.ts"
  - "packages/front/test/fixtures/panic/input.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-411
---

# T-P6-301 — array from a length

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
A result type that a library declaration only claims is not used to decide a test.

## Why
```ts
export function fromLen(): boolean { return Array.from<number>({ length: 1 }).every((x) => typeof x === "number") }   // Node: false
```

The result type of the library declaration is a claim, not a fact: the overload `from<T>(arrayLike: ArrayLike<T>)` accepts an object with no elements. The emitted callback is `fun x => pure true`, so "this function never answers `false`" is a theorem. No cast, and no assumption covers it.

## Read first
- `packages/front/src/lower/expr.ts`, the folding of `typeof`
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W3

## Instructions
1. Red first: the program above, `Array.from({ length: n })` with and without a type argument, with a mapping function (safe where it ignores its first argument), and `new Array<number>(n)` if it is accepted.
2. List the ES members whose declared result type JavaScript does not guarantee (read `lib.*.d.ts` for a type parameter that no argument carries a value of) and give each one an answer: refused, a located assumption, or the true type.
3. The common idiom `Array.from({ length: n }, (_, i) => …)` must not be lost if it is accepted today.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/claimed-element-types.test.ts packages/translate/test/claimed-element-types.test.ts` → exit 0, red before the fix
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of `Array.from` over an array-like.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
