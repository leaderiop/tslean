---
id: T-P6-231
title: "`[...s]` over a text is refused TSL-E512, where `for…of` over it is emitted"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-230, T-P11-10, T-P6-360, T-P6-362]
human_gate: null
touches:
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/model-run/expr/array.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/translate/test/spread-of-a-text.test.ts"
  - "packages/translate/test/fixtures/spread-of-a-text/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-231 — a text spread into a list

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf181-impl-T-P6-228: found by the probe of that task. Loud: a located refusal.

## Goal
`[...s]` is the list of the code points of `s`, the list a `for…of` over it already walks.

## Why
```ts
export function chars(s: string): string[] { return [...s] }
```
is refused `TSL-E512`: "element … str → str[] has no conversion". The flow of a spread item lands at the array's own type, which is right for an array and says nothing of a text. The list exists: `expr.ts#codePoints` (ECMA-262 §22.1.5.1).

## Read first
- `packages/translate/src/expr.ts`: the spread of a `Set` in an array literal, `codePoints`
- `packages/tsir/src/flows.ts`: the target of a spread item

## Instructions
1. Red first: a text alone, beside other items, twice, with pairs and lone halves of surrogates, of a literal type and of a union of literals.
2. Follow the spread of a `Set`. Ask `baseTypeOf` (T-P6-228) what the item is.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/spread-of-a-text.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `Array.from(s)` and `new Set(s)`, which are library calls.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-10, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-10 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-10. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-362: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T22:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `model-run.ts` was split by T-P6-362. The task now names `model-run/expr/array.ts`; the table old name → new module is in the handoff of T-P6-362. The claim narrows or adds as the code asks.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/array.ts`, `expr/iteration.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.
