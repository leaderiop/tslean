---
id: T-P6-269
title: "With `noUncheckedIndexedAccess` off, an element inside a literal or a conditional at a place typed `T | undefined` is refused TSL-E246"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T03:07Z
size: S
priority: normal
depends_on: [T-P6-217, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/front/src/lower/expr/absentable.ts"
  - "packages/front/test/unchecked-element-in-a-literal.test.ts"
  - "packages/front/test/fixtures/unchecked-element-in-a-literal/**"
  - "packages/translate/test/unchecked-element-in-a-literal.test.ts"
  - "packages/translate/test/fixtures/unchecked-element-in-a-literal/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "packages/front/src/types/other-modules.ts"
  - "packages/front/test/recursive-type-of-another-module.test.ts"
  - "packages/front/test/unchecked-index-names.test.ts"
  - "packages/translate/test/tag-decided-in-order.test.ts"
  - "packages/translate/test/fixtures/tag-decided-in-order/**"
  - "fixtures/provenance/*unchecked-element-in-a-literal*"
  - "spec/changes/CCR-EL-811.md"
  - "packages/translate/test/recorded/requests/translate/unchecked-element-in-a-literal.json"
  - "packages/translate/test/recorded/0c8b1ca13258325eb127448fc8527ea349b03d114ca4950aa8a64a4fc85de5b5.json.gz"
  - "packages/translate/test/recorded/1f6d5900465baad82896b3d5c12a68b141d09808bb186b9fcb0f5ed852dde106.json.gz"
  - "packages/translate/test/recorded/ff688b0b947f3ba45864c0e11bf28f58f941b51ca390eefdf25a0a6eb1872e2c.json.gz"
  - "packages/translate/test/recorded/d387bff4fae288c16262ddb50b6b55c5609e1313c8fb4f7b82cee72c17fe1cf0.json.gz"
  - "packages/translate/test/recorded/fa1bf22c8f29c41ba4932adddfbd0b3f35abcdf5f29e77f3267cf079faabcfa9.json.gz"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/fixtures/panic-element-in-a-literal/**"
  - "fixtures/provenance/*panic-element-in-a-literal*"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-811
---

# T-P6-269 — unchecked element in a literal

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf177-impl-T-P6-217: found by the probe of that task. Loud: a located refusal.

## Goal
An index read inside a literal, a conditional or a function is the option of the element where the position is typed `T | undefined`, as it is at a returned value and an argument.

## Why
With `xs: string[]` and the flag off:

```ts
interface B { readonly v: string | undefined }
function box(b: B): string { return b.v ?? "none" }
box({ v: xs[0] })                                                         // TSL-E246
function list(xs: string[]): (string | undefined)[] { return [xs[0]] }    // TSL-E246
function arm(xs: string[], b: boolean): string | undefined { return b ? xs[0] : "d" }   // TSL-E246
```

Each is accepted with the flag on. The checker types the literal by the weakened element (`{ v: string }`), so T-P6-27 refused every such item. Since T-P6-217 an item at a place typed `unknown` is accepted: what holds it is lowered at the type of its position (`LANDED`), and what reads the checker's own type of the holder is refused (`landsUnread`).

One thing is harder than at `unknown`: a place declared as a union is narrowed by what is stored in it. `const o: A | C = { v: xs[0] }` with `A = { v: string }` and `C = { v: undefined }` is narrowed to `A` by the weakened literal, so `o.v` would be read as a `string`.

## Read first
- `packages/front/src/lower/expr.ts`: `useTakesAbsent`, `landsUnread`, `atUnknownPlace`, `landedType`
- The row of `TSL-E246` in `spec/components/008-tsl-diagnostics.md`

## Instructions
1. Red first: an item of an object, a tuple and a list literal, a nested one, an arm, a function body, each returned, passed, declared and assigned.
2. Extend the question of `landsUnread` from `unknown` to a type that admits `undefined`. Keep refused a position whose declared type is a union that the stored value narrows.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/unchecked-element-in-a-literal.test.ts packages/translate/test/unchecked-element-in-a-literal.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted, over a list with the element and one without
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `const x: T | undefined = xs[i]` and `x = xs[i]`, where the checker narrows the name itself.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/landing.ts`, `expr/absentable.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2027-01-01T03:07Z · obj-O5 · claimed
- By order of the coordinator, on 4180aaa0a, the landing head of T-P6-346 + 347. First whether each form still is refused.
- The same branch takes the two rows that T-P6-346 owes, and the two messages of `OBJECTIVES.md` O5 (TSL-E118, TSL-E512) unless they touch too many recordings.
