---
id: T-P6-764
title: "The report says that no caller hands in a list with an empty place"
phase: P6
lane: evidence
status: done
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
- [x] Each row of the table is a test: PROVEN, the answer of Node for both lists, and the theorem rests on `c:callers`; red before the change
- [x] A row for each way through a caller, and for the forms from inside that are refused
- [x] A declaration that takes nothing, or only numbers, has no new words in its entry of `inputs`
- [x] `drt` and `analyze`: a test says that no list they build has an empty place, or the handoff says what shows it
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Two values in the model for the two lists.

## Handoff log

### 2026-12-31T04:35Z · obj-O1 · claimed → review (code 22cc3dc11, on 0cc153b38)
- **Changed:** `c:callers` says that no list from a caller has an empty place, and so do the row of a theorem, the last lines on the screen, the docs and EL-COMP-013 §4. EL-COMP-014 §1 names the way in from a caller. CCR-EL-764.
- **`unknown`:** a declaration that takes one has a row in `inputs` now, with the words "(an `unknown`: only that no list in it has an empty place)". It is not in `state.through` for that alone: no accepted program writes through an `unknown`.
- **Report on the corpus:** 55 more declarations in `inputs` (191 → 246), `callers` and `assumptions` of 97 theorems. The verdict, the status of each theorem, `state` and every other entry are the same. Made again after the rebase: nothing moved.
- **Red before the change:** with the old `caller-inputs.ts` and the new tests, 8 rows red. The rows with a declared type stay green there, for `c:callers` was in their list already; what was missing is the text, which has a row of its own.
- **Hand mistakes:** 12. The first run killed 8; the four that survived got the row "an `unknown` is named beside a number, and in a constant", and it kills them.
- **Ran:** `tsc`; `check-test-types`; the ten files of `packages/cli/test` that read the entry or the report, and `packages/drt/test/arbitrary.test.ts`: 1029 passed on 13db7f7c4. After that only `list-with-a-hole.test.ts` changed: 32 passed. Gate parts `static-steps`, `test-lists`, `source-readers`, `source-rows` green on 13db7f7c4.
- **Not run:** the whole suites (`cli-suite`, `drt-suite`, `features`), which are for the gate; `pnpm check`; the DRT mutants: of `packages/drt` only a test changed.
- **Limits:** "no way in from inside" is a search in 73 forms and by the refusals of the front end, not a proof; nine of the refused ones are test rows. That `drt` and `analyze` build no such list is read in their code and tried: 1200 draws of three types, one counterexample. The words are the same for each `unknown`, also where a declaration never looks into a list.

### 2026-12-31T04:39Z · obj-O1-rev-430 · review → done (head fcd16c36d)
**Did.** Read the whole change: code, tests, the two components of the specification, the report. Approved.
**Acceptance.** The four rows are met. Whole suites (cli, drt, features): in the gate. `pnpm check` is not claimed.
**Tree.** fcd16c36d on main 0cc153b38.
**Probes.**
- *A list with an empty place, made inside a program:* 38 declarations of my own. Refused: `Object.assign`, `defineProperty`, `structuredClone`, `splice`, `copyWithin`, `sort`, an index written by a destructuring, a `for`-`of` or `??=`, `new Array(...ns)`, `Array.apply`, `Array.from` of an object with a `length`, the groups of a regular expression, a caught value. Accepted, and without an empty place in Node: `slice`, `fill`, `JSON.parse`, a rest parameter. Found none.
- *A list of the program that a function of the caller makes sparse:* `cb(a)` with `cb: (xs: U[]) => void` is accepted, and `cb` can write `a[9] = 1`. `a:function-input` covers it: `cb` is assumed to write nothing that it is handed. A function that is given back and reads the list later has `a:unwritten`.
- *A write through an `unknown`:* `push`, `sort`, `reverse`, an index, a property, `Object.assign`, `freeze`, `Map.set`, a call of it, storing it in a constant, and what would run its code (`String`, a template, `JSON.stringify`): each refused. So `state.through` is right without it.
- *The corpus report,* compared field by field with the one of the base: 470 declarations and 956 theorems, in the same order. `c:callers` came to 55 declarations and 54 theorems, `callers` grew in 97 theorems; nothing was lost, no old row of `inputs` changed but for an `unknown` in it, `state` is the same. No other field differs.
**Commands.** `vitest run` of `list-with-a-hole`, `proven-limits` and `arbitrary`: exit 0, 510 tests. The static steps: passed.
**By the author, not repeated by me.** The new rows red on the old code; the 12 mistakes made by hand; the other files that read the entry or the report.
**Not run by me.** Whole suites; the corpus report was compared, not made again.
**Limits.** That no program makes such a list is a search, his and mine, and no proof. The entry is worded the same for an `unknown` that is never asked for a list.
**Recordings, regenerated artifacts, flakes, baseline-only.** Regenerated: `.reports/tsl/verify/report.json` and its digest. No flake seen.
**Valid for.** This head, and a rebase whose range-diff shows only "=". If the report has to be made again on a join: when it differs from the join's own report by `c:callers`, `callers` and `inputs` only.
