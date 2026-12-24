---
id: T-P6-137
title: "A destructuring declaration with a type annotation (`const { a }: { a: Len } = { a: xs }`) binds its names at the annotated type, so R-Exact judges the flow"
phase: P6
lane: front
status: in-progress
owner: wf147-impl-T-P6-137
claimed_at: 2026-12-24T19:33:20Z
size: S
priority: critical-path
depends_on: [T-P6-108]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/annotated-pattern.test.ts"
  - "packages/front/test/fixtures/annotated-pattern/**"
  - "packages/translate/test/annotated-pattern.test.ts"
  - "packages/translate/test/fixtures/annotated-pattern/**"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-137 — the annotation of a destructuring declaration

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-rev-T-P6-108`, which met it in a review probe. The unions of T-P6-108 are not needed to reproduce it: it is on `main` at b3b8a8b95.

## Goal
The value of `const <pattern>: T = e` flows into `T`, as the value of `const x: T = e` does, and each name is read from it at `T`.

## Why
`destructure` (`packages/front/src/lower/stmt.ts`) gives its temp the initializer's own type and drops the annotation, so there is no flow site and no conversion. Extracted with no diagnostic and accepted by Lean, with a **wrong value**:

```ts
type R = { readonly length: number }
export function b4(xs: string[]): boolean { const { a }: { a: R } = { a: xs }; return Array.isArray(a) } // Lean: false, Node: true
export function b6(d: Date): boolean { const { a }: { a: { getTime(): number } } = { a: d }; return Array.isArray(a) }
```

The undestructured `const o: { a: R } = { a: xs }` is `TSL-E305`. The same hole is loud in Lean when the name is used at its type: `const { a }: { a: string | number } = { a: s }` with a `typeof a` test, `a.length` on `R`, and each record member of a union (`string | Options`).

## Read first
- `lowerPatternDeclaration` and `destructure` of `packages/front/src/lower/stmt.ts`; how `const x: T = e` declares its local; T-P6-86, T-P3-15

## Instructions
1. Record the failures red: `b4` and `b6` above, a widening (a record with a missing optional field), a union of primitives, an array and a nested pattern, `let`.
2. The temp of an annotated declaration has the annotated type, so the existing flow rules and conversions apply; an annotation the mapper refuses is that refusal.
3. A pattern with no annotation keeps its lowering, byte for byte.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/annotated-pattern.test.ts packages/translate/test/annotated-pattern.test.ts` → exit 0: `b4` and `b6` are `TSL-E305`, and Node-vs-Lean rows for the admitted cases of instruction 1
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A destructuring assignment (`TSL-E215`) and destructuring parameters (T-P6-45), unless the measurement shows the same defect.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
