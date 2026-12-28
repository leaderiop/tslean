---
id: T-P6-432
title: '`d["x"]` of a dictionary from outside is proven `undefined` when `d` has no own key `x`, and Node reads it from the prototype of `Object.create({ x: 1 })`; no assumption says so'
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-27T21:26Z
size: M
priority: critical-path
depends_on: [T-P6-421, T-P6-440]
human_gate: null
touches:
  - "packages/front/src/no-prototype.ts"
  - "packages/front/test/dictionary-prototype.test.ts"
  - "packages/front/test/fixtures/dictionary-prototype/**"
  - "packages/front/src/registry/effect.ts"
  - "packages/front/test/fixtures/kept-functions/**"
  - "packages/front/test/kept-functions.test.ts"
  - "packages/front/test/fixtures/no-prototype-package/**"
  - "packages/front/test/mutation-registry.test.ts"
  - "packages/front/test/no-prototype-package.test.ts"
  - "packages/translate/test/fixtures/no-prototype-record/**"
  - "packages/translate/test/no-prototype-record.test.ts"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/translate/test/fixtures/unknown-prototype/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/unknown-prototype.test.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "tests/t-p5-08-adapter-boundary.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-468
---

# T-P6-432 — A key read of a dictionary that has a prototype of its own

> **Filed 2026-12-27T21:19Z under PROTOCOL §16** by obj-O9; found by obj-O7 in the review of T-P6-421, run again in the front and in Node by obj-O9.

## Goal
What Lean proves about a key read of a dictionary from outside rests on an assumption that the report states.

## Why
`f = (d: Readonly<Record<string, number>>) => d["x"] ?? 0` is accepted, and so is `d[k]`. `f(Object.create({ x: 1 }))` is 1 in Node. The model reads own keys only (`JsMap.ownGetM`), so for a dictionary without own keys the result is 0. The register has the nine realm assumptions and nothing else. `a:realm.6` says that *declared* properties are own; `x` is not declared. A name of `Object.prototype` is no such case: there the model stops.

## Instructions
1. Decide first, in EL-COMP-007 §10, which of two it is: a located entry for each value from outside that such a read can get to, as `a:prototype` does for an `in`; or a sentence in `a:realm.6` with a located reliance at the read, as for a spread. Nearly every program with a dictionary has such a read, so count the entries on the corpus and on the generality projects before the choice.
2. Every other question to a dictionary that sees the prototype, if TSLean accepts it, with its answer here.
3. A dictionary the program makes itself needs no entry. `JSON.parse` neither.

## Acceptance criteria
- [x] `packages/front/test/dictionary-prototype.test.ts` → exit 0, red before the change
- [x] The text is false of `Object.create({ x: 1 })` and true of `{}`
- [x] Hand-applied mutants of each branch are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)
## Out of scope
- An `in` of an `unknown` value: T-P6-421.
## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:31Z · obj-O9 · the count, before the choice
- 0 reads by key in what the front extracts of the corpus (191 functions), qadi (75), tempo (58), std-semver (13), compare-versions (4) and zod (3); luxon is refused as a project. So 0 entries for each solution. This says little today: qadi has about 30 `Record<string`, and no function that reads one by key is extracted yet. Count again when more of qadi is.
- 393 fixtures of the tests (13,569 functions): 39 entries with one per read; 58 with one per value, 25 of them from calls of `Effect`, to be shown false alarms one by one; 33 without those, one for each declaration. No value there gets to both an `in` and a read by key.
- Choice, agreed with the coordinator: one entry per value from outside, joined with `a:prototype` of T-P6-421. Two commits: the entry first, with the false alarms, then the calls of `Effect`.
- `d["toString"]` and the other 11 names of `Object.prototype`: Node answers the inherited member, the model stops (`JsMap.ownGetM`, run in Lean). No false value.

### 2026-12-27T21:57Z · obj-O9 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-440: a function that a built-in keeps can ask too, and had no entry (`fs.push((d) => …)`). The same rule goes on this branch.

### 2026-12-27T23:10Z · obj-O9 · claimed → claimed (ready for review; the reviewer sets `done`)
- Did: a value from outside that can get to a read by key of a dictionary has one entry, joined with the one for an `in`; the text says for each question what breaks it. A modelled call of `Effect` hands on what it is given and is no value from outside. `EFFECT_ROWS` has `onlyCalls`, the functions a row only runs: `succeed` and `fail` hold theirs, so `Effect.succeed((d) => d["x"] ?? 0)` has its entry.
- Commits, on f20b0506b of T-P6-421: 7c3c91fd2 (the joined entry, which can land alone), then 62feb6feb, 1248ca83a, 744659399 and 6daa84f0b (`Effect`, and the functions that are kept).
- Acceptance: branch `tsl/T-P6-432-kept`, 6daa84f0b. On 744659399: `node scripts/record-tsir.mjs --check` exit 0, 430 recordings; 268 related test files, 12,946 passed and 1 failed, the pinned table of the rows, which lacked the new column; 6daa84f0b repairs that test and changes nothing else, and it passes. On 1248ca83a, the same source: goldens 53 and corpus 158 byte-identical.
- Tree: 98679f6d48e03811d7211dd28e91d518661bb390
- Baseline-only: no
- Probes: 28 mutants by hand before the kept functions, and 11 after; all killed, two of the 11 after the rows `onlySync` and `onlyGen` were added
- Regenerated artifacts: recorded TSIR
- Flakes: none
- Evidence: the commits above. The 25 false alarms of `Effect` are shown one by one in `dictionary-prototype.test.ts`.
- Deviations: none
- Open: count the entries again when more of qadi is extracted.
- Next: T-P6-440 and T-P6-421 land first. T-P6-442 changes names of instances: make the recordings again after the rebase.

### 2026-12-28T00:04Z · obj-O7-rev-421 · review → done, approved; one gate for T-P6-421 and T-P6-432
- **My programs**, each extracted alone, 50. The exemption of the key of an entry of `Object.entries(d)` cannot be fooled by any way tried: a second name for the entry, a helper that writes it, a destructuring assignment, `reverse`, `sort`, `Object.assign` and `delete` are refused; a changed key, a shadowed name and an index have their entry. A function in a record or a list given to `succeed`, `fail`, `sync`, `map`, `flatMap`, `gen` or `all` has its entry. A Layer is refused, `TSL-E402`.
- **Known false alarm, on the safe side**: a dictionary that the program builds from values from outside (`{ a: d }["x"]`) gives the entry of `d`.
- **Mutants by hand**: 18, all killed. The task's own six test files: 260 green before the rebase; 11 files, 305 tests, after it.
- **Rebase**: on T-P6-440, T-P6-442 and T-P6-451; the numbers of the revisions (EL-COMP-007 1.60, EL-COMP-013 1.35, whose row named an old revision of EL-COMP-007), and one recording made again. `record-tsir.mjs --check`: 431 recordings are what the front end gives.
- `pnpm check` is deferred to the sentinel (PROTOCOL §9.2).

### 2026-12-28T01:14Z · obj-O7-rev-421 · done → done, what the gate's guards found
- The first run of the gate was red in `source-readers` and `guards`; the tests I had run did not read them. Four causes, repaired on this branch by me, the reviewer:
  - `no-prototype.ts` kept a list of array methods and compared a form id. It reads both from the catalogue now (`facts.callbacks`, the reference of the row). So the first parameter of a comparator of `sort` and `toSorted` is in the exemption too: it is an entry of the same list. `findIndex`, `flatMap`, `findLast` and `findLastIndex` are calls without a form (`extCall`), before and now, and keep an entry they do not need.
  - `no-prototype.ts` asks the Effect registry (`effectOnlyCalls`): it is a core seam, in the closed list of `tests/t-p5-08-adapter-boundary.test.ts`, BEH-EL-025, INV-EL-021 and the traceability.
  - `no-prototype-package.test.ts` extracted in a `beforeAll`; it does so inside its tests.
  - `unknown-codec.test.ts` of T-P6-412 starts Lean and was missing in `SPAWNING_TESTS`.
- `typecheck:packages` exit 0; 10 test files, 340 tests, green.
- **The change of `no-prototype.ts` has another reader**, a868d9042a7000864 (obj-O1-rev-430): yes to 8b4092e0e. 38 functions with the file before and after it: two answers differ, the first parameter in a comparator of `sort` and of `toSorted`, and both are right on Node. Of the 151 rows of the catalogue with an element first, only the methods of an array can have `Object.entries(d)` as the receiver. The rows `ownInSort` and `ownOfSecond` are added on their advice.
