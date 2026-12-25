---
id: T-P6-176
title: "A `Map` built from entries of one variant is refused at a map of the union (TSL-E512)"
phase: P6
lane: translate
status: done
owner: wf161-impl-T-P6-176
claimed_at: 2026-12-25T04:02Z
size: S
priority: normal
depends_on: [T-P6-166]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/variant-in-map.test.ts"
  - "packages/translate/test/fixtures/variant-in-map/**"
  - "fixtures/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-388
---

# T-P6-176 — a map of one variant at a map of the union

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf156-impl-T-P6-166`, which met it in a probe. It is loud, never a wrong value.

## Goal
A `Map` whose values are narrower than the declared map's lands at the declared map, its keys and their order kept.

## Why
Type-valid and extracted, then refused by the translator:

```ts
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export const one = (n: number): ReadonlyMap<string, U> => new Map([["k", { _tag: "A", a: n }]])
```

`TSL-E512`, "result at body[0].value: Map<str, RecordA> → Map<str, U> has no conversion". The conversion catalogue converts an array, a tuple (T-P6-166) and a record's fields, and no map, but into `unknown`.

## Read first
- `plan` and `tupleIntoTuple` in `packages/translate/src/convert.ts`
- `missingField` in `packages/front/src/ownership/exact.ts`: it does not look into a map's values, so a value conversion that fills a field with `none` has no exactness check behind it

## Instructions
1. Record the failure red through the real compiler: a map literal of one variant, one beside a nil, and a `Record<string, U>`.
2. Convert the values, the keys kept in order. Refuse a value conversion that fills a field with `none` (`absent`), unless the front end is taught to report its path first.
3. A mutable `Map` is a shared object: check that the front end refuses or models a write through either name before converting one.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/variant-in-map.test.ts` → exit 0, red before the fix: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- The elements of a `Set`: they are primitives.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T04:21Z · wf161-impl-T-P6-176 · in-progress → review
- Did: `convert.ts#mapIntoMap` lands a map in a map of the same keys and the same kind (ES `Map`, or string-keyed plain object) value by value; the entry list is mapped, so keys and order are kept and no key is compared again. A value conversion that would fill a field with `none` is refused. The typing of a tuple whose terms leave their type open is now the shared `typedAs`. Spec 008 (`TSL-E512`), CCR-EL-388. New test and fixture, rows in `convert.test.ts`.
- Acceptance:
  - `npx vitest run packages/translate/test/variant-in-map.test.ts` → exit 0, 3 passed. Red before the fix: exit 1, 2 of 3 failed (the third pins refusals, which hold on both sides); a probe through extract and translate showed each function that needs the conversion refused `TSL-E512`
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
  - 94 test files, `--maxWorkers=4`, on the rebased tree → exit 0, 2015 passed: those of `packages/translate/test` that name a map or whose fixture does, with `convert`, `typed-walks`, `walk-guard` and `vitest-projects`
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` 10 11 12 13 53 60 70 74 82 83 84 85 86 88 (full names) → exit 0, all ok
  - `node spec/scripts/check-{registries,links,ccr}.mjs` → exit 0 each; `node scripts/check-plan.mjs --touches-diff T-P6-176` → exit 0
- Tree: `441477ef5346c38a556902a7b0804aa40fa5c1a8` (commit `b0062c181ee3b4338180b8b85efd9b7db25580d9`, before this entry); base `1e2bf7c7a49400087c6f45d77a5f55745154a360`
- Baseline-only: yes for what ran; no full check (§9.2)
- Probes: 11 hand-applied mutants, all killed by `convert.test.ts`: the rule removed → 5 rows of the maps; the plain test removed → `an ES map into a plain object`; the key test removed → `a map into a map of other keys` and `… whose keys need a conversion`; only an unconvertible key refused → the latter; a value with no conversion kept → `a map whose values have no conversion`; an identity value refused → `a map whose value type is a function of fewer parameters`; the `absent` test removed → `… would gain a field` and `… below them`; the map read untyped, the map built untyped → `a map of options`; the value not converted → 4 rows; `typedAs` inverted → 15 rows.
- Instruction 3 (a mutable `Map`): the front end refuses `TSL-E313` a map converted under a second name and written through the source, through the wider name, in a record field or as a parameter; pinned in `refused.ts`. A map written under one name only, before or after it lands, is emitted and agrees with Node (`writtenBefore`, `writtenAfter`).
- Regenerated artifacts: unchanged; `drt-mutation --check-fresh` fresh.
- Flakes: none.
- Evidence: this branch.
- Deviations: 1. Instruction 1 names a `Record<string, U>`: one built by `Object.fromEntries` or passed on is converted. An object LITERAL at a `Record<string, V>` stays `TSL-E512` for every `V`, `number` included, because it is lowered as a record: another defect, filed as T-P6-185. 2. `vitest.config.ts`: one `SPAWNING_TESTS` entry.
- Open: `new Map([["k", { _tag: "N", n }]])` at a union whose variant `N` has an optional field the literal lacks stays `TSL-E512`, though the literal is exact: it needs `missingField` in `packages/front/src/ownership/exact.ts` (held by T-P6-160) to read a map's values.
- Next: the reviewer runs the `packages/translate` suite once.

### 2026-12-25T04:39Z · wf161-rev-T-P6-176 · review → done
- Verdict: approved (PROTOCOL §9.2, merged before the full check). One row added by the reviewer; no defect in the code.
- Acceptance, re-run: `npx vitest run packages/translate/test/variant-in-map.test.ts packages/translate/test/convert.test.ts` → exit 0, 136 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Mutations of `mapIntoMap` (reviewer's own, 13): 12 killed (entries reversed; an identity value refused; the plain test inverted, and one way only; a key that needs a conversion accepted; `absent` ignored; the value planned the other way round; `calling` dropped, killed by `variant-in-map.test.ts` only; the map read untyped; the result typed as the source; the key read by another projection; a fixed binder). 1 survived: the depth not counted. Closed by the new row `maps nested deeper than the catalogue looks` in `convert.test.ts`, which kills it.
- Probes (throwaway, through extract, translate, Node and the real Lean compiler): a mutable map converted and then written in a closure, by a callee, by `delete` and `clear`, after a call, through an option, a list, an outer map or a `let` is refused by the front end each time (`TSL-E313`, `E217`, `E100`); `w === s` is `TSL-E303`; `Object.keys`, a spread and `JSON.stringify` of a value whose excess key the conversion drops are `TSL-E305`. Emitted and elaborated: a union of primitives, tuples, `Nilable`, functions of fewer parameters, fractional keys; where the probe could state a guard, it agreed with Node.
- Deviations accepted: T-P6-185 is filed and T-P6-EXIT depends on it; the `SPAWNING_TESTS` entry is exempt (§8); the exact literal that lacks an optional field stays a loud refusal.
- Pre-merge gate on the tree rebased onto `0f489ca1e` (commit `d2bcdbbaf`):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 265 files, 3999 passed (record 3be1f80f07e3cec0)
  - every source guard, `tests/vitest-projects.test.ts` and the seven other files the wave names → exit 0, 571 passed
  - the static steps of §9.2 rule 3 → exit 3 (their pass), all ok; steps 53, 74, 86, 88 → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-176`, `check-registries`, `check-links`, `check-ccr` → exit 0
- R4: no regenerated artifact listed; the corpus is unchanged. Baseline-only: yes for what ran (no failure); no full check (§9.2).
