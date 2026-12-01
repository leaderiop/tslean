---
id: T-P2-36
title: "Narrow the T-P2-32 translator refusals: static type tests, string/map iteration, definitely-assigned `let`"
phase: P2
lane: translate
status: in-progress
owner: wf23-impl-T-P2-36
claimed_at: "2026-12-01T07:07:19Z"
size: M
priority: normal
depends_on: [T-P2-32]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/narrow-translator-refusals.test.ts"
  - "packages/translate/test/fixtures/narrow-translator-refusals/**"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/tuples.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-268
---

# T-P2-36 — Narrowing translator refusals

> **Filed by:** T-P2-32 (omp-translate-32), 2026-09-29. None of these occurs in the corpus today (0 goldens); each was ill-typed Lean or a silent drop before T-P2-32, now a registered refusal.

## Goal

Translate, exactly, what T-P2-32 refuses only for lack of an emission:

1. `typeTest` `isUndef`/`isNull`/`isArray` and an undecided `typeof` (`TSL-E500`; used to emit `TsLean.Value.isUndef`, which does not exist): decide from the static type where it fixes the answer (an option's absent value, a statically non-array type), as `typeofDecision` does for `typeof`; refuse only a genuinely dynamic test.
2. `for…of` over a string (code points, ECMA-262 §22.1.5) and over a `Map` (entries in insertion order) (`TSL-E500`).
3. `let x: T;` with no initialiser (`TSL-E508`; used to emit `TsLean.TslValue.undef : T`): TypeScript's definite-assignment check (strict) guarantees a write before any read; emit a well-typed placeholder only where the front-end proves it unobservable (a TSIR flag), otherwise keep the refusal.
4. `yield*` / generator blocks stay with the P5 adapters.

## Acceptance criteria

- [ ] each item has a Node-vs-Lean row (real compiler) or keeps a documented refusal
- [ ] `pnpm check` exits 0

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/test/**` → `packages/translate/test/narrow-translator-refusals.test.ts`, `packages/translate/test/fixtures/narrow-translator-refusals/**`, `packages/translate/test/expr.test.ts`, `packages/translate/test/stmt.test.ts`
