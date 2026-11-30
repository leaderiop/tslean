---
id: T-P0-53
title: "The type mapper tests the wrong ElementFlags bits: every fixed tuple is refused TSL-E115"
phase: P0
lane: front
status: in-progress
owner: wf10-impl-T-P0-53
claimed_at: 2026-11-30T05:04:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/types.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P0-53 — Tuple element flags

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P5-02 (omp-adapters, 2026-09-29): `Effect.all([a, b])` has a tuple result.

## Goal

A fixed-length tuple type (`[number, string]`, `readonly [A, B]`) maps to TSIR `tuple`; a tuple with a rest, variadic or optional element keeps refusing with `TSL-E115`.

## Why

`mapTuple` (`packages/front/src/types.ts`) refuses when `elementFlags[i] & 0b11` is set, with the comment "rest (bit 0) and variadic (bit 1)". The TypeScript 7 `ElementFlags` are `Required = 1`, `Optional = 2`, `Rest = 4`, `Variadic = 8` (`typescript/unstable/sync` `ElementFlags`). So the test refuses Required and Optional elements, and would ACCEPT a Rest or Variadic one. Measured on `main` (1e9cfd1, `extractProgram` on a scratch project): `(p: [number, string]) => p[0]`, `readonly [number, string]`, a function returning `[1, "a"]`, `[number, ...string[]]` and `[number, string?]` are ALL refused `TSL-E115 tuple with rest or variadic member` — no silent wrong meaning today (a rest tuple is refused because its first element is Required), but no tuple is ever admitted. Every `Effect.all` over a tuple (EL-COMP-011 §7) is blocked by it (`packages/front/test/adapter-effect.test.ts` pins `allRow` at `TSL-E115`).

## Read first

- `packages/front/src/types.ts` `mapTuple`, `mapAliasTargetNode` (TupleType branch, which checks the SYNTAX for rest/optional and is correct)
- `packages/translate/src/types.ts` (`tuple → T × U`) and how the translator emits tuple values and `p[0]`

## Instructions

1. Refuse when `flag & (Optional | Rest | Variadic)` (14, `ElementFlags.NonRequired`); keep the syntactic check of the alias path.
2. Measure what the translator does with the newly admitted tuples (literal, index read, destructuring is refused by the lowering) against Node; refuse at the front what the emission would get wrong.
3. Regenerate goldens/corpus, list the status changes, re-measure the corpus build.

## Acceptance criteria

- [ ] `[number, string]` maps to `tuple`; `[number, ...string[]]`, `[number, string?]`, `[...T]` refuse `TSL-E115` — unit tests in `packages/front/test/types.test.ts`
- [ ] every newly extracted declaration builds and its Lean agrees with Node (a `#guard` probe)
- [ ] `pnpm check` exits 0

## Out of scope

- Effect adapter changes: `Effect.all`'s lowering already builds its tuple TSIR member by member (T-P5-02).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
