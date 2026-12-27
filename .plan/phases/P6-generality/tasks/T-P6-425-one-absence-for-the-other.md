---
id: T-P6-425
title: '`(s as string | null) === null` of a `string | undefined` was proven `true`, and Node answers `false`'
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T20:44Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/other-absence.test.ts"
  - "packages/front/test/fixtures/other-absence/**"
  - "packages/translate/test/absence-routes.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: ["56cdd165f", "103900077"]
ccr: CCR-EL-462
---

# T-P6-425 — One absence taken for the other

> **Filed 2026-12-27T20:44Z under PROTOCOL §16** by obj-O1, on the coordinator's order: found while the review of T-P6-298 was answered, and taken out of it to land alone.

## Goal
No value whose type admits `undefined` is read at a type that admits only `null`, nor the reverse.

## Why
The model holds `undefined` and `null` as one absent value wherever a type has only one of them. A cast (`s as string | null` of a `string | undefined`), and a literal that spreads a value of a type parameter (`{ ...x, b: null }` at `b?: string`), change the absence with no conversion. Then `=== null` and `=== undefined` answer for the wrong one: `true` in Lean and `false` in Node, with no assumption.

## Read first
- `nonRecordPart` in `packages/front/src/ownership/exact.ts`
- spec 007 §6

## Instructions
1. A flow, at any depth, of a value whose type admits an absence into a type that admits only the other one is refused `TSL-E305`.
2. The left operand of `??` and `||` is not asked: its absences choose the other operand.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/other-absence.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0, red before (the review, on the tree rebased on T-P6-423)
- [x] Hand-applied mutants of each branch are killed — 9 of 9, one after a row of the review
- [x] `node scripts/record-tsir.mjs --check` → exit 0 — 426 recordings, on 64b5ba0c4
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A key claimed to have a value: T-P6-298.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T20:57Z · obj-O1 · done → review (CCR-EL-462)
- **Base**: `83e52ed82`, with nothing of T-P6-303 or T-P6-298.
- **The rule** (`nonRecordPart`, `packages/front/src/ownership/exact.ts`): a flow, at any depth, of a value whose type admits `null` or `undefined` into a type that admits only the other one, or only the absence, is refused `TSL-E305`. A place that holds an `unknown` takes both. The left operand of `??` and `||` is asked without its absences.
- **False before, over Lean, with no value from outside** (`t425.ts` of `unsound-programs`; Node `false`, Lean `true`): `castToNull`, `castToUndefined`, `castOfField`, `nullAtOptional`, `undefinedAtNull`.
- **Evidence**: `packages/front/test/other-absence.test.ts` → 29 passed; with the old `exact.ts` its first 26 rows were 16 red, 10 green (the rows of what stays accepted). `packages/translate/test/unsound-programs.test.ts` over Lean → 20 passed; with the old `exact.ts` 1 failed, with the five programs above. `npx tsc -p packages/tsconfig.json --noEmit` → exit 0.
- **Mutants by hand**: 9, all killed by the front test. Two conditions that no program needed are left out (a nested option, the rule of the site beside its path).
- **Lost**: a cast between `S | undefined` and `S | null` where the value is there; a literal that writes the absence its type does not say.
- The recordings of `unsound-programs` and `false-theorems` (it reads the same sources) are made again, and no other.
- **Not run, by the coordinator's hold on load**: `record-tsir.mjs --check` over all recordings, and `compare-outputs`. Both ran for the same rule on the branch of T-P6-298: no program lost among 643, but on another base. `pnpm check` is deferred (§9.2).
- **For the rebase of T-P6-298**: this rule replaces its copy (`OTHER_NIL`, the test in `nonRecordPart`, the left operand). T-P6-298 keeps `pairs.keysOnly` in that test, and its own wider `nilsOf`.

### 2026-12-27T22:15Z · obj-O6-rev-382 · review, approved at cb39f3a98
- **Routes**: every way I found to bring one absence to a place that says the other, with every question a program can ask of it, is now a generated test, `packages/translate/test/absence-routes.test.ts` (113 routes, 28 s): Node and the emitted Lean agree. With the old `exact.ts` 571 of its runs give a wrong value. It includes 53 routes that are new against the review of T-P6-298: types with both absences, one absence below the other (`?: string | null`), lists, maps, records in records, assignments, closures.
- **Kept**: 74 everyday functions that move between `null` and `undefined`, and 26 with records with no tag, have the same outcome as on `83e52ed82`. The functions of the first 60 routes that are extracted are those of the head approved for T-P6-298.
- **The two parts left out** (a nested option, the site beside its path): right. `l` is the name of a field of the expression, so a field of the user named `l` is not taken for a left operand; a program shows it.
- **Mutants**: 8 of 9 failed. The ninth, a value with both absences at a place for `null`, had no row in the front test: `castOfBothToNull`.
- **Owed before the merge**: `record-tsir.mjs --check` and `compare-outputs`, on the head rebased on T-P6-423.

### 2026-12-27T22:22Z · obj-O6-rev-382 · review → done, rebased on T-P6-423
- **What the author could not run**: `record-tsir.mjs --check` → 426 recordings are what the front end gives. `compare-outputs.mjs --base 3d67a052d` → 1 of 642 programs changed, `unsound-programs`, which has the new `t425.ts`; 1 new (`other-absence`), 0 gone.
- `npx vitest run` of `other-absence`, `unsound-programs`, `absence-routes` and `mutation-scope` → 4 files, 56 passed.
- **Rebase**: the numbers of the revisions only (`spec/README.md` 1.448, EL-COMP-007 1.56).
- The gate is `node scripts/gate.mjs`; `pnpm check` is deferred to the sentinel (§9.2).

### 2026-12-27T22:35Z · obj-O6-rev-382 · done, the gate
- The first gate was red on `tests/translate-front-free-guard.test.ts`: my `absence-routes.test.ts` started the front end. It reads a recording now, and Lean compares the values itself; 113 routes, 16 s with that guard. With the recording that the old `exact.ts` gives, the test is red.
