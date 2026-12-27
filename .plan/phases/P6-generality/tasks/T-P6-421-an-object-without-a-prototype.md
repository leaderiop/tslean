---
id: T-P6-421
title: '`"toString" in v` of an `unknown` value is `true` in Lean and `false` in Node for `Object.create(null)`, and no assumption says so'
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-27T19:55Z
size: L
priority: critical-path
depends_on: [T-P6-412, T-P6-423]
human_gate: null
touches:
  - ".reports/tsl/drt/ceilings.json"
  - ".reports/tsl/drt/divergences.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "fixtures/README.md"
  - "fixtures/apps/unknown-questions.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus.lean"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/verify.test.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/test/fixtures/no-prototype-package/**"
  - "packages/front/test/fixtures/no-prototype/**"
  - "packages/front/test/no-prototype-package.test.ts"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/translate/test/fixtures/unknown-prototype/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/translate/test/unknown-prototype.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "scripts/drt-mutation.mjs"
  - "scripts/run-check.mjs"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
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

6. A corpus module with one exported function per question TSLean accepts of an `unknown` (`typeof`, `=== null`, `=== undefined`, `Array.isArray`, `in`, `Object.hasOwn`, a read behind its guard, truthiness, `Object.keys`, length, equality), so that Node and Lean are compared on each. The 28 defects of the model that the review of T-P6-412 made are then all found, 7 of which no corpus function shows today; where `packages/drt/test/unknown-carrier.test.ts` has the row already, name it.

## Acceptance criteria
- [ ] The two new test files → exit 0, red before the change
- [ ] The report of each program under *Why* has the assumption at its entry, with the line of the `in`; a program without such an `in` has none more than before
- [ ] The text is false of `Object.create(null)`, `Object.create({ x: 1 })` and a nested one, and true of `{}`
- [ ] Node against real Lean for `{}`, and the refusals of instruction 3
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model that knows the prototype of an object.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
