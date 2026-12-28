---
id: T-P6-421
title: '`"toString" in v` of an `unknown` value is `true` in Lean and `false` in Node for `Object.create(null)`, and no assumption says so'
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-27T19:55Z
size: L
priority: critical-path
depends_on: [T-P6-412, T-P6-423, T-P6-440]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/test/fixtures/kept-functions/**"
  - "packages/front/test/kept-functions.test.ts"
  - "packages/front/test/fixtures/no-prototype-package/**"
  - "packages/front/test/fixtures/no-prototype/**"
  - "packages/front/test/no-prototype-package.test.ts"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/translate/test/fixtures/unknown-prototype/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/unknown-prototype.test.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-024]
evidence: []
ccr: CCR-EL-460
---

# T-P6-421 — An object with another prototype, asked `k in v`

> **Filed 2026-12-27T19:55Z under PROTOCOL §16** by obj-O9, on the coordinator's order; stacked on T-P6-412.

## Goal
Nothing TSLean proves about `k in v` of an `unknown` value is false of the program in Node: what comes from outside is assumed in the report, what the program makes itself is known or refused.

## Why
`(v: unknown) => typeof v === "object" && v !== null && "toString" in v` is accepted. Lean proves by `rfl` that it is `true` of `TsLean.Unknown.obj []`; Node answers `false` for `Object.create(null)`. The same for `"constructor" in v` and `k in v`. With `Object.create({ x: 1 })`, `"x" in v` is `true` in Node. A dictionary brings the fault in too: `(d: Readonly<Record<string, unknown>>) => f(d)` with `f` as above. The report names no assumption about it; only a comment in `lean/TsLean/Value.lean` does.

## Read first
- `TsLean.Unknown` and `hasProperty` in `lean/TsLean/Value.lean`: `other .object` is any other object, and `in` of it is a model failure
- `dateReliances` in `packages/front/src/ownership/realm.ts`: the same assumption for a value typed `Date`
- spec 007 §10; T-P6-311 (each assumption has a counterexample)

## Instructions
1. The assumption says what the model needs: every ordinary object reached from the value, nested ones too, has exactly `Object.prototype` as its prototype, and `Object.prototype` has its standard members only.
2. It belongs to each value from outside that can reach an `in` of an `unknown` (a parameter, a field, a dictionary, the result of a foreign call), stated at the entry the value comes in by, with the `in` it reaches.
3. A value made in the program is never assumed. `Object.create(null)`, `Object.create({ x: 1 })`, `Object.groupBy`, the groups of a match, `Object.setPrototypeOf`, `{ __proto__: null }`, a namespace import, a class instance and a function widened to `unknown`: where one can flow to such an `in`, the program is refused. A row for each, also through a package, so that it stays so when one gets a model. `JSON.parse` is fine: a row that it is accepted.
   `Object.groupBy` with string keys was accepted and widened to `obj`, with no caller at all: its refusal is T-P6-423. A package function with a contract that answers a dictionary or an `unknown` is a value from outside (instruction 2).
4. Where does a class instance go today, `obj` or `other`: in the model, in the codec, in the front.
5. Every other question to an `unknown` that depends on the prototype, if TSLean accepts it, with its answer here: `for in`, `Object.keys`, spread, `==`, `String(v)`, a template literal, `instanceof`, `Array.isArray` of a proxy. `Object.hasOwn(v, k)` agrees with Node; `d[k]` of a dictionary is a model failure for a name of `Object.prototype`.

Instruction 6, a corpus module with one function per question, is T-P6-434 since 2026-12-27T21:31Z.

## Acceptance criteria
- [x] The two new test files → exit 0, red before the change
- [x] The report of each program under *Why* has the assumption at its entry, with the line of the `in`; a program without such an `in` has none more than before
- [x] The text is false of `Object.create(null)`, `Object.create({ x: 1 })` and a nested one, and true of `{}`
- [x] Node against real Lean for `{}`, and the refusals of instruction 3
- [x] Hand-applied mutants of each new branch are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- One corpus function per question to an `unknown`, and the new mutants of the model: T-P6-434.
- A read by key of a dictionary from outside: T-P6-432.
- A model that knows the prototype of an object.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:31Z · obj-O9 · plan amendment (PROTOCOL §6.3)
- Instruction 6 and its touches went to T-P6-434, so that the assumption can land without it. The status is unchanged.

### 2026-12-27T21:31Z · obj-O9 · claimed → claimed (ready for review; the reviewer sets `done`)
- Did: each value from outside that can get to an `in` of an `unknown` value has one `external` assumption, `a:prototype.<name>.<n>`, of the declaration it comes into; the note names every such `in` (`packages/front/src/no-prototype.ts`, called in `extract.ts`; `verify.ts` reads the id). Nothing more is refused by it. Rule: EL-COMP-007 §10 and EL-COMP-013 §3 and §4 (CCR-EL-460).
- Acceptance: on 09abf4ae3, the base before the last rebase, with the same code: `node scripts/record-tsir.mjs --check` exit 0, 427 recordings; the TSIR goldens and the Lean corpus `--check` exit 0, unchanged; typecheck exit 0; 11 related test files, 536 tests, exit 0. On dc38207c9: the two front files and the mutation scope, 72 tests, exit 0. No whole suite and no `pnpm check` by the author.
- Tree: branch `tsl/T-P6-421-outside`, dc38207c9 on 3d67a052d; the reviewer's branch `tsl/T-P6-421-outside-review` carries it on, with one row more.
- Baseline-only: no
- Probes: 19 mutants by hand, 3 of them killed only after rows were added; 4 more on the row of the package, killed. In nine programs Lean proves the statement, Node contradicts it for `Object.create(null)` or `Object.create({ x: 1 })`, and the entry is there.
- Regenerated artifacts: recorded TSIR; no golden, no corpus report, no digest
- Flakes: none seen
- Evidence: 3c729a9b0, 08e33b0df, ccce48e50 (as rebased by the reviewer on f90865645)
- Deviations: 1. What a call without a body is given is taken to get to every other such call, so an entry can name an `in` the value never gets to. T-P6-432 takes that away for the calls of `Effect` that have a model. 2. The package of `no-prototype-package.test.ts` is one written for the test: `js-yaml` (no types) and the headers of `effect` are refused before the rule.
- Open: T-P6-432 (`d["x"]` of a dictionary from outside has no entry); T-P6-434.
- Next: after each rebase `node scripts/record-tsir.mjs --check`, then the four test files under `touches`.

### 2026-12-27T21:57Z · obj-O9 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-440: a function that a built-in keeps can ask too, and had no entry (`fs.push((d) => …)`). The same rule goes on this branch.

### 2026-12-27T22:55Z · obj-O9 · claimed → claimed (ready for review; the reviewer sets `done`)
- Did: one commit more, f20b0506b: the parameters of a function that a built-in keeps come from outside. `fs.push((d) => strIn(d)); return fs` had no entry, and Node breaks it. What a function written in the call answers comes from where its body says, so the call has no entry for it.
- Acceptance: branch `tsl/T-P6-421-kept`, f20b0506b, on 19ac7f271 (the review head of T-P6-440): `node scripts/record-tsir.mjs --all` writes nothing; goldens 53 and corpus 158 byte-identical; the seven test files of the task pass. Before that rebase, on the same code: 263 related test files, 12,797 tests passed, and the setup of `oracle.test.ts` failed.
- Baseline-only: no
- Probes: 6 mutants by hand, all killed
- Regenerated artifacts: recorded TSIR
- Flakes: `packages/translate/test/oracle.test.ts`, setup, reason not kept, at load 66 to 92; alone it passed, 7 of 7
- Evidence: f20b0506b
- Deviations: none
- Open: T-P6-432
- Next: T-P6-440 lands first.

### 2026-12-28T00:04Z · obj-O7-rev-421 · review → done, approved; one gate for T-P6-421 and T-P6-432
- **My programs**, each extracted alone: about 125 that hand out a kept function. Every accepted one has its entry; only `JSON.parse` of a text and a map of the program's own objects have none, which is right.
- **Mutants by hand**: 6, all killed. The task's own tests: 134 green.
- **Added by the review**: `packages/translate/test/unknown-prototype.test.ts` in `SPAWNING_TESTS`; a row that pins the refusal of a package which hands an object to a function it is given.
- **Rebase**: on T-P6-440, T-P6-442 and T-P6-451; the numbers of the revisions only (EL-COMP-007 1.59, EL-COMP-013 1.34).
- `pnpm check` is deferred to the sentinel (PROTOCOL §9.2).

### 2026-12-28T02:20Z · obj-O7-rev-421 · done → done, the first landing is whole (`gate.mjs --merge --without 659a76dc6`)
- The gate could not tell whether 659a76dc6 was taken back, since other commits changed the same lines. Compared by hand, it was not. The lines of the test and its fixture were changed by 1aafeabc5 (it reads recorded TSIR, and names T-P6-423); the lines of `no-prototype.ts` were changed by T-P6-440 (da7478ede).
