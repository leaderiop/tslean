---
id: T-P6-304
title: "The translator throws a `TypeError` on `xs.find(isA)?._tag === \"A\"` where the predicate `isA` claims a `_tag` the record does not have"
phase: P6
lane: translate
status: done
owner: obj-O5
claimed_at: 2026-12-31T04:10Z
size: S
priority: normal
depends_on: [T-P6-360]
human_gate: null
touches:
  - "packages/translate/test/recorded/**"
  - "packages/translate/src/expr/held.ts"
  - "packages/translate/test/claimed-tag-through-chain.test.ts"
  - "packages/translate/test/fixtures/claimed-tag-through-chain/**"
  - "fixtures/provenance/packages_translate_test_fixtures_claimed-tag-through-chain_tsconfig.json_input.ts.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-304 — claimed tag through an optional chain

> **Filed 2026-12-26 by wf193-impl-T-P6-301**, found while probing T-P6-301 (the same on the unchanged tree: the call is the modelled `find`).

## Goal
A tag that a type predicate claims, read through `?.`, is refused like the same read without the chain, never a crash.

## Why
```ts
export interface B { readonly v: number | undefined }
const isA = (b: B): b is { readonly _tag: "A"; readonly v: number | undefined } => true
export function f(xs: readonly B[]): boolean { return xs.find(isA)?._tag === "A" }
```

`TypeError: Cannot read properties of undefined (reading 'name')` at `refuseField` (`packages/translate/src/expr.ts`): the caller tests `presentType(expr.arg.type)`, and hands the message the type with its `undefined`, which is no record. `const r = xs.findLast(isA); r !== undefined && r._tag === "A"` is refused `TSL-E500` as it should be. The exception takes the whole module with it.

## Read first
- `packages/translate/src/expr.ts`: `refuseField` and its callers
- T-P6-225 (the refusal of a field a predicate claims)

## Instructions
1. Red first: the program above, with `find` and `findLast`, `===` and `!==`, and a tag of another name.
2. Correct every caller that hands `refuseField` a type that may be an option, not this one alone.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/claimed-tag-through-chain.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of the claimed field.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/field.ts`, `expr/held.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-31T04:35Z · obj-O5 · claimed → review
- Did: `refuseField` (`held.ts`) names the record of a type that may also be absent, so no caller can hand it a type that it throws on (instruction 2). The read is refused `TSL-E500`.
- Since T-P6-464 the `TypeError` no longer took the module with it: the declaration was refused as a defect of ts-lean (`TSL-E599`).
- `findLast`, which instruction 1 names, is refused by the front end (`TSL-E214`) and does not reach the translator; the rows use `find`.
- Acceptance, on 1b035f57d, with T-P6-267 on top: `npx vitest run packages/translate` exit 0, 5713 passed, `claimed-tag-through-chain.test.ts` among them. The other checks are in the handoff of T-P6-267.
- Probes: the hand mutant that takes the change back is killed.
- Regenerated artifacts: one new recording.
- Open: none.

### 2026-12-31T04:36Z · obj-O5 · review → review (the test on the old code)
- With the five source files of f327b78e1 in the place of this branch's: `claimed-tag-through-chain.test.ts` 1 of 1 red, with the `TypeError` of the task at three functions.

### 2026-12-31T04:36Z · obj-O1-rev-262 · review → done
- **Approved:** 27af9800c, with the handoff of b6011cc88.
- **Kind of change:** local. **Whole suites: in the gate.**
- **Read:** the change and its rows. `refuseField` takes the present part of the type itself, so no caller can hand it a type without a record. That is instruction 2, for all callers at once.
- **By the author, green on 1b035f57d:** all of packages/translate, 5,713 tests, `claimed-tag-through-chain.test.ts` among them, which is red on the old translator. The mutant that takes the change back is killed. The other checks are in the entry of T-P6-267.
