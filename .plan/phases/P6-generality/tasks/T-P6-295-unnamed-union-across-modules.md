---
id: T-P6-295
title: "A record with a field of an unnamed union (`(string | number)[]`) does not cross modules: each module has its own copy, Lean rejects the program and the whole project fails"
phase: P6
lane: translate
status: claimed
owner: wf191-impl-T-P6-295
claimed_at: 2026-12-26T11:43Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/unnamed-union-across-modules.test.ts"
  - "packages/translate/test/fixtures/unnamed-union-across-modules/**"
  - "fixtures/README.md"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/type-decls.ts"
  - "spec/README.md"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/src/lean-names.ts"
  - ".reports/tsl/drt/mutation.json"
  - "packages/front/test/fixtures/variant-shape-collision/input.ts"
  - "packages/translate/test/claimed-nil-constant.test.ts"
  - "packages/translate/test/core-name-guard.test.ts"
  - "packages/translate/test/derived-instance-names.test.ts"
  - "packages/translate/test/index-variant-narrowing.test.ts"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/literal-tag-unions.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/mutation-emit-types.test.ts"
  - "packages/translate/test/mutation-names-lean-names.test.ts"
  - "packages/translate/test/mutation-type-decls-audit.test.ts"
  - "packages/translate/test/mutation-type-decls.test.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/nilable-assertions.test.ts"
  - "packages/translate/test/nilable-operand-of-or.test.ts"
  - "packages/translate/test/nilable-union-alias.test.ts"
  - "packages/translate/test/nilable-union-conditional.test.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "packages/translate/test/string-or-array-unions.test.ts"
  - "packages/translate/test/string-or-date-union.test.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "packages/translate/test/union-tag-binder.test.ts"
  - "packages/translate/test/variant-in-map.test.ts"
  - "packages/translate/test/variant-shape-collision.test.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/cross-module-ref.test.ts"
  - ".reports/tsl/verify/report.json"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - "spec/components/009-discriminated-unions.md"
  - "packages/front/src/types/structural.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/variant-in-tuple.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-413                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-295 — unnamed union across modules

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
One unnamed union has one Lean type in a program, or a value crosses by a conversion at every position.

## Why
```ts
// types.ts   export interface V { readonly x: number; readonly pre?: readonly (string | number)[] }
// shared.ts  export function parsePre(s: string): (string | number)[] { return [s, 1] }
//            export function isBig(v: V): boolean { return v.x > 10 }
export function inferred(s: string): V { const pre = parsePre(s); return { x: 1, pre } }   // Lean rejects
export function passed(vs: readonly V[]): boolean { return vs.some(isBig) }                // Lean rejects
```

Extract and translate pass; Lean says "has type `List Shared.Sum_StringOrNumber` but is expected to have type `List Sum_StringOrNumber`". One module that fails sets a whole library to 0 in the census. std-semver meets it once its first refusals are lifted (0 of 90 end to end in a rewritten copy).

## Read first
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/6-real-code-and-trust.md`, Finding D

## Instructions
1. Red first: the two functions above, and the controls that work today (`vs.some((v) => isBig(v))`). Every position: a result, an argument, a function passed as a value, a field, a constant, an element of a tuple.
2. Prefer one declaration of the union for the whole program, as `Shapes` does for records (T-P2-09), over one more conversion at each position. Say in the handoff why if you choose otherwise.
3. T-P6-279 concerns a member no alias declares, in one module: read it first and do not solve it twice.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/unnamed-union-across-modules.test.ts` → exit 0, red before the fix, and the fixture builds in real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Unions the program names.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
