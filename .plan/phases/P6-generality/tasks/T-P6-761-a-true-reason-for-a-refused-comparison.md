---
id: T-P6-761
title: "The reason of a refused comparison is true for every program"
phase: P6
lane: translate
status: done
owner: obj-O9
claimed_at: 2026-12-31T03:14Z
size: S
priority: normal
depends_on: [T-P6-740, T-P6-751]
human_gate: null
touches:
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/test/silenced-type-errors.test.ts"
  - "packages/translate/test/mutation-expr-s02.test.ts"
  - "packages/translate/test/mutation-expr-s08.test.ts"
  - "packages/translate/test/compared-types.test.ts"
  - "packages/translate/test/fixtures/compared-types/**"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P6-761 — The reason of a refused comparison is true for every program

> **Filed 2026-12-31T03:20Z under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order, from the review of T-P6-740. It lands in the round after the one that has T-P6-740.

## Goal
Whoever reads why `===` is refused reads something true of the program.

## Why
`emitEq` refuses two operands whose Lean types differ, with "no value is of both types" (T-P6-740). The refusal is right: Lean has no `==` of two types, and the term of before did not build. The reason is false when both sides may be absent in the same way.
TypeScript accepts `twoAbsent(a: number | undefined, b: string | undefined) { return a === b }` without a comment, and Node gives `true` for two `undefined`. The comment in `eq.ts`, "Of two types TypeScript reports the comparison", is false for it too.

Tried on fb1b02da5 (2026-12-31). The text after "`===` / `!==` of a … has no emission:" is the reason:

| Form | Example | Now | Is the reason true? |
|---|---|---|---|
| `undefined` on both sides | `number \| undefined`, `string \| undefined`, with `===` and `!==`; also boolean and text, bigint and number, a string enum and a number, `a?.n === b?.s` | refused, "no value is of both types" | no |
| `null` on both sides | `number \| null`, `string \| null` | refused, "no value is of both types" | no |
| Literals, both may be absent | `1 \| undefined`, `"a" \| undefined` | refused, "no value is of both types" | no |
| Different nils | `number \| undefined`, `string \| null`, reported by TypeScript | refused, "no value is of both types" | yes |
| `never` | a text after `typeof a === "string"` returned, against a number | refused, "no value is of both types" | yes, and no run gets there |
| Both nils on one side | `number \| null \| undefined`, `string \| null` | refused, "a `T \| null \| undefined` value with anything but `null` or `undefined` has no emission (test the nils first)" | yes |
| A shared literal | `1 \| "a"` and `1 \| "b"`; `number \| "a"` and `"a" \| "b"`; `number \| string` and `string \| boolean` | translated, constructor by constructor | no refusal |
| A library value of an unknown type | against `null` or `undefined`; only in a unit test, no program known | refused, "no value is of both types" | not known |

## Scope
1. A reason that is always true, for example "Lean compares two values of one type only", and a comment in `eq.ts` that fits it.
2. The three tests that expect the old text.
3. No other refusal and no other term: this task changes words.

## Acceptance criteria
- [x] One row for each form of the table, with the exact text of the reason, or with the value of Node in the real Lean compiler where the form is translated
- [x] `twoAbsent` stands in a fixture without a silencing comment: Node gives `true` for two `undefined`, and we refuse
- [x] No text in `packages/*/src` says "no value is of both types"
- [x] The recordings and the emitted Lean of every recorded program are the same but for that text
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T03:20Z · obj-O9 · filed and claimed
- Work starts when T-P6-740 and T-P6-751 have landed.

### 2026-12-31T06:07Z · obj-O9 · claimed → review
- **Head:** 6635b319d on `tsl/T-P6-761-R11`, on T-P6-751 (2c920293f). It lands on `tsl/T-P6-740-751-761`, after T-P6-740 and T-P6-751. This entry is a commit of the task file alone. `claimed_at` was 6 minutes ahead of the clock and is corrected.
- **Changed:** the reason is now "Lean compares two values of one type only", and the comment in `eq.ts` says that TypeScript also accepts two types that share a nil. No other refusal and no other term.
- **Rows** (`compared-types.test.ts`): ten refused forms with their exact text, nine of them with what Node gives for the shared nil; four translated forms compared with Node in the real Lean compiler. No fixture has a silencing comment.
- **Not a row:** the forms with different nils, which TypeScript reports, so T-P6-762 refuses them first; and a library value of an unknown type, for which no program is known.
- **Price** against T-P6-751: 1 of 777 programs changed, silenced-type-errors, in the text of the reason; no TSIR changed; compared-types is new.
- **Green on 6635b319d:** tsc, guards, static-steps, source-readers, source-rows; `check-gate-readers.mjs --any --since 0`; `record-tsir --check`; 12 test files with 486 rows.
- **Not run by me:** the whole suites. No front source is changed, so `lower-panic*`, deep-types-cost and construct-coverage were run for T-P6-740 only.

### 2026-12-31T07:53Z · obj-O1-rev-262 · review → done
- **Approved:** 6635b319d. Its range-diff to 3f0ae9d9e, which I had read, differs only in the context lines.
- **Kind of change:** local: one reason and one comment. The whole run is the hold for T-P6-740, T-P6-751 and T-P6-761 together: two holds of landing place 1, on code that differs in three files of T-P6-757 in `packages/cli` only. Head 3abd5d903 on main fd022f430, files run / reused, all green: front 367 / 5, translate 431 / 4, drt 51 / 0, tsir 41 / 21, smt 20 / 3, script-tests 118 / 66, features 12 / 3; among them `lower-panic*`, `deep-types-cost`, `construct-coverage` and `lean-of-recordings.test.ts`. Head ba79ebde0 on main fa4ace8a7: cli 52 / 60 and the other suites green, five of the six throw-free shares green. The sixth was red in `literal-of-many-elements/refused.ts#joinedList` alone, a row of T-P6-256 at Lean's limit of heartbeats, which T-P6-768 repairs. The entry stands on b6c66097f, which has these commits unchanged. **Open when I write this:** throw-free whole together with T-P6-768, and the gate readers. The landing merges only when both are green.
- **Read:** the new reason, "Lean compares two values of one type only", is true for every program that gets it. The comment in `eq.ts` is corrected with it. No text in packages, spec or docs says "no value is of both types" any more.
- **On the landing base:** T-P6-659 and T-P6-514 (`tsir/0.21`). All commits are equal in the range-diff; one new commit makes the recordings again. I compared the 580 common recordings field by field: only the tenth assumption, the version, the content hash and `noConstruction` on 20 records differ.
