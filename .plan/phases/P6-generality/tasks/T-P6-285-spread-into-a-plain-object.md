---
id: T-P6-285
title: "An object literal with a spread or a conditional spread is refused at a string-keyed plain object and at an `unknown` place"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-218, T-P13-03, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/spread-merge.ts"
  - "packages/translate/test/spread-into-a-plain-object.test.ts"
  - "packages/translate/test/fixtures/spread-into-a-plain-object/**"
  - "packages/translate/test/literal-of-unknown-values.test.ts"
  - "packages/translate/test/fixtures/literal-of-unknown-values/refused.ts"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-record/refused.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-285 — a spread into a plain object

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf186-impl-T-P6-218, from its probes. Loud: a located refusal, the same before that task.

## Goal
An object literal with a spread, where the place takes a string-keyed plain object or an `unknown` value, is the plain object its sources make.

## Why
With `x: unknown`, `b: boolean`, `n: number`, `r: Record<string, number>`, `u: Record<string, unknown>` and `show(v: unknown)`:

```ts
show({ ...(b ? { x } : {}), n: 1 })                  // TSL-E512
const m: Record<string, number> = { ...r, k: n }      // TSL-E305
show({ ...u })                                        // TSL-E101 "a spread base"
```

`stringKeyedLiteral` builds the object as `Object.fromEntries` of the list of its properties, and takes a literal whose sources are all properties written in it. A spread copies the own properties of its value in own-key order (ECMA-262 §13.2.5.5, §7.3.26 CopyDataProperties): a list of pairs spread into that list, `Object.entries(r)` for a plain object, and one of two lists for a conditional of literals.

## Read first
- `packages/front/src/lower/expr.ts`: `lowerObjectLiteral`, `stringKeyedLiteral`, `spreadSources`

## Instructions
1. Red first: each form above, first, last and between two properties, with a key given twice, integer-like keys, and a spread of `undefined`.
2. The spread of a record that is no plain object stays refused: its type does not name every key it may hold.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/spread-into-a-plain-object.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted, the order of the keys included
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A spread at a place of a declared record type.

## Handoff log

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/object.ts`, `expr/spread-merge.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
