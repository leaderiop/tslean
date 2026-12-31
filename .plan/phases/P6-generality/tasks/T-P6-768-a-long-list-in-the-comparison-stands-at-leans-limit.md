---
id: T-P6-768
title: "A long list in the comparison with Node stands at Lean's limit: the same text was green once and red once"
phase: P6
lane: process
status: review
owner: obj-O7
claimed_at: 2026-12-31T06:32Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/support/throw-free-library.ts"
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/value-printer.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/**"
  - "packages/translate/test/recorded/requests/translate/throw-free-compared.json"
  - ".reports/tsl/drt/mutation.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-768 — A long list in the comparison with Node stands at Lean's limit

> **Filed under PROTOCOL §16** (O7). Found by landing place 2 in the hold of T-P6-763.

## Goal
Whether the comparison of a function with Node gets an answer from Lean does not depend on how near its text stands to a limit of Lean.

## Why
- `joinedList` of `fixtures/literal-of-many-elements/refused.ts` joins a list with one of 3,000 numbers. The comparison (T-P6-573, T-P6-705) writes that list three times into one Lean definition: what the library got, what it gave, and the result.
- Lean answered this text at 04:26 on 2026-12-31, and refused the very same text at 07:10 with `maximum number of heartbeats (200000)` in its compiler. T-P6-763 only had the question asked anew.

## Scope
1. The long values of a comparison are divided over definitions of their own, each far from the limit. The limit is not raised and the program is not made shorter.
2. The other functions whose comparison needs more than half of the limit are found.

## Acceptance criteria
- [x] `joinedList` is compared, with every definition under half of Lean's limit.
- [ ] A row: one element of a long list that differs is red, in the result, in what the library got and in what it gave.
- [ ] The six whole shares are green, and with half of the limit too; what is still over it is named here.

### 2026-12-31T07:41Z · obj-O7 · claimed → review
- **Code** in b655ce438. The printer of values gives each long part, and each piece of 256 elements of a long list, a definition of its own (`partsOf`, in place of the function `later`). Two equal parts are one definition. The limit of Lean is not raised, and the comparison is of the same values.
- **`joinedList`** with whole calls: 5 of 5 the same, no fault, 74 parts. No error with limits of 100,000, 50,000 and 25,000 heartbeats. Before, five of its eleven definitions took 138,727 to 192,806 of 200,000.
- **As strict as before.** In `throw-free-compared`: one element changed at the start, in the middle or at the end of the list of the function, and no call is the same any more. That is a difference in what the library got. In `value-printer`: a divided list of 3,000 is equal to itself only, not with one element changed at five places, one less, one more, or two exchanged, all under 25,000 heartbeats. **A long list that differs only in the result, or only in what the library gave, has no row of its own.** All three are written by the same printer and compared by the same equality, so the second row covers them by the code and not by a run. The criterion stays open for the reader to judge.
- **Whole shares with half of the limit (100,000), nothing kept:** 1, 2, 3 and 4 green, and no program met the limit. The only programs that have parts there are `literal-of-many-elements/calls.ts` and `input.ts`. **Shares 5 and 6 with half of the limit are not run to the end:** I stopped them to free the machine for the red row of T-P6-757. They run beside the review, and that criterion is open until then.
- **Run, green,** with nothing kept, before the rebase on main: `value-printer` (30); `throw-free-compared`: its 31 other rows, and the new row after two mistakes of mine in the row itself were repaired (the wrong tsconfig, and a wrong expectation of the number of calls). Types of the packages and of the tests.
- **Not run:** the six shares with Lean's own limit, whole suites, `affected`, static-steps.
