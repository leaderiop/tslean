---
id: T-P6-597
title: "A function whose result is a record is compared with Node by its value, not only for whether it throws"
phase: P6
lane: drt
status: review
owner: obj-O5
claimed_at: 2026-12-30
size: S
priority: normal
depends_on: [T-P6-573]
human_gate: null
touches:
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/support/throw-free-results.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/**"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-597 — Results that are records, compared

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order (objective O5), from the review of T-P6-573 by a16a6959638695214.

## Goal
A wrong field in a result that is a record is found by the comparison of T-P6-573.

## Why
Of 8,619 functions that say they throw nothing, 894 are compared for the throw alone since their result "has no term that Lean compares" (run of 586e31fc0). A value that differs there is not seen. It is the largest group that is left.

## Instructions
1. Count which types stand behind the 894: records, unions, tuples, maps, and results that hold a function.
2. `valuePrinter` writes records and unions already, and `derivingInstance("BEq", ...)` of `test/support/lean-probe.ts` gives Lean the comparison, as `test/support/union-answers.ts` uses it. Use both where the type allows it. A type that holds a function stays compared for the throw alone.
3. Say what the whole run costs before and after. It runs in the daily check of main.

## Acceptance criteria
- [x] The number of functions compared for the throw alone because of their result, with the reason for each kind of type that is left.
- [x] A row where one field of a result is wrong, and the comparison finds it.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-30T14:20Z · obj-O5 · claimed → review
- Did: `test/support/throw-free-results.ts` (new) says why values of a type are not compared, and derives in Lean the equality of each declaration that a compared result reaches and the translator gives none: unions, records that hold one, recursive and mutual ones, maps of them. `throw-free.ts` compares each other result by its value. A value that claims a wrong literal type is printed as the text or number that Lean keeps, at every depth (before: in lists, tuples and options only).
- What stood behind the results without a term, by the types of all 9,172 functions of the recorded programs: 1,342, of which 36 hold a function. The largest: records 334, records with unions 295, objects of the library 159, unions by `typeof` 68, maps 66, `unknown` 59, records with tuples and unions 32, tuples 31, void 29, enums 28, recursive unions 24.
- **After (whole run of 1bdd1c91b on main 04e5b693d, seed 573, 5 cases):** 7,854 by value, 18 on a filled object, 269 where the model fails at each call, 617 for the throw alone, 414 not compared. 32,082 calls as Node. **No value of Lean differs from Node's.** For the throw alone because of the result: 167, of 894 that the task counted. 142 give a value that Node cannot copy out of the module (such as a function), 14 hold an object of the library such as an iterator, 11 are void. The other 450 of the 617 reach a library function without a body (391), are async (38) or read the clock (21).
- That run had two faults, both without an answer of Lean: `shared-types/deep.ts#lists` and `#optional`, whose type of eleven levels passes the greatest size of an instance. The bound is higher now, and that program has no fault.
- Wrong field found: `results.ts` has a function for each kind of result; with each 7 in the TSIR made an 8, all 13 are found as "Lean another value".
- Cost, share 1 of 6, one worker, Lean asked every time, same machine under load: 455 s of processor time before (04e5b693d), 374 s after (4c3b8da80). It is no dearer; the difference is within what the load does.
- Acceptance: `throw-free-compared.test.ts` 17 of 17 on this head; share 1 whole, green on 4c3b8da80.
- Tree: cd32f1f40cebf61cd64ed8f0b5aed1c548ab2667; base c1c1c6d57 (T-P6-371, 663, 672 on place 2's round)
- Baseline-only: no
- Probes: 6 mutants (a map by its size, no equality derived, a literal printed strictly, a function inside a record not seen, no order of declarations, no end at a recursive type): 6 killed; "no order" lived until a union got a row that only a record reaches.
- Regenerated artifacts: one recording, of the fixture `throw-free-compared`
- Flakes: none
- Evidence: the numbers above
- Deviations: none
- Open: the whole run is not repeated on this base, which has other recordings; the check `throw-free` of the gate does it. Whole suites not run.
- Next: a result that holds a function stays compared for the throw alone.
