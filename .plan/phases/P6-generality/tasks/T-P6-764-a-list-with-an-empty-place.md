---
id: T-P6-764
title: "The report says that no caller hands in a list with an empty place"
phase: P6
lane: evidence
status: claimed
owner: obj-O1
claimed_at: 2026-12-31T03:59Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/test/list-with-a-hole.test.ts"
  - "packages/cli/test/proven-limits.test.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/drt/test/arbitrary.test.ts"
  - "vitest.config.ts"
  - "docs/getting-started.md"
  - "spec/changes/CCR-EL-764.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/014-jsarray-semantics.md"
  - ".reports/tsl/verify/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-764
---

# T-P6-764 — A list with an empty place comes only from outside, and the report says it

> **Filed 2026-12-31T03:59Z under PROTOCOL §16** (O1) by obj-O1 on the coordinator's order, found by the questions of T-P6-716. It lands before the rest of T-P6-716.

## Goal
Whoever reads a PROVEN about a list knows that it does not speak of a list with an empty place, such as `[3, , 2]`.

## Why
TypeScript lets a caller pass `[3, , 2]` as `readonly (number | undefined)[]`, and `new Array<number>(3)` as `readonly number[]`. The model has one value for `[3, , 2]` and `[3, undefined, 2]`. Node passes over an empty place in `every`, `some`, `filter`, `map` and `reduce`.

Tried on d2bcfe469 (2026-12-31), with `ts-lean verify` and Node:

| Program | PROVEN, for the model's 3, undefined, 2 | Node, `[3, , 2]` | The theorem rests on |
|---|---|---|---|
| `(xs: L) => xs.every((v) => v !== undefined)` | false | true | `c:callers`, which says nothing of it |
| `(xs: L) => xs.some((v) => v === undefined)` | true | false | the same |
| `(xs: L) => xs.filter((v) => v === undefined).length` | 1 | 0 | the same |
| `(xs: L) => xs.reduce<number>((k, v) => k + (v ?? 10), 0)` | 15 | 5 | the same |
| `(xs: L) => xs.map((v) => v ?? 7)[1] ?? 0` | 7 | 0 | the same |
| `(u: unknown) => Array.isArray(u) && u.every((v) => v !== undefined)` | false | true | nothing of the caller: "one whose parameters are all `unknown` takes none: nothing can be wrong there" (`caller-inputs.ts`) |

No way in from inside a program was found, in 73 forms. Refused: `Array(3)`, `new Array(n)`, a write to `length` in nine forms, a write to an index in eleven, `delete`, `[1, , 2]`, a class that extends `Array`, `Reflect`. Accepted, and without an empty place in Node: `Array.from({ length: 3 })`, `Array.of`, `split`, `with`, `toSorted`, `flat`, `concat`, `Object.values`. A constant or a function of a package, of a `.js` file or of a `declare`, and a call whose error is silenced, is refused.

So it comes from a caller: as a parameter, in a record, in a `Map`, in a list, in the object of a class, or as the answer of a function that the caller hands in. Not as a rest parameter: JavaScript writes `undefined` in each place there.

`drt` and `analyze` build lists without empty places only (`fc.array`; EL-COMP-010 names the domain), so neither can show the difference. The runner notes an empty place in a list that Node gives back.

## Scope
1. `c:callers` says it, in words for a user, and so do the line on the screen and the docs.
2. A declaration that takes an `unknown`, now or later, rests on `c:callers` for this only.
3. No change of a verdict, of the model or of what is refused.

## Acceptance criteria
- [ ] Each row of the table is a test: PROVEN, the answer of Node for both lists, and the theorem rests on `c:callers`; red before the change
- [ ] A row for each way through a caller, and for the forms from inside that are refused
- [ ] A declaration that takes nothing, or only numbers, has no new words in its entry of `inputs`
- [ ] `drt` and `analyze`: a test says that no list they build has an empty place, or the handoff says what shows it
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Two values in the model for the two lists.

## Handoff log
