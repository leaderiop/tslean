---
id: T-P6-597
title: "A function whose result is a record is compared with Node by its value, not only for whether it throws"
phase: P6
lane: drt
status: done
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

### 2026-12-30T14:13Z · obj-O1-rev-430 · review → done (head 2b86985ac)
- **Did:** review of 608ef9fd0 to 2b86985ac on c1c1c6d57, approved. Tests and their support only; no source of ts-lean changes.
- **Can a difference be hidden now?** "Same" is said only where Lean's `==` holds between its value and the term of Node's. I read each equality this uses: numbers, texts, lists, `Nilable`, maps (their entries in order), sets, `unknown`, dates, and those derived for records and unions. All compare every part. A value of Node that is not of its type is an error in the printer, and is never given a term, but for a literal type, where Lean keeps the text or the number.
- **Acceptance:** the first two criteria hold: the counts are the author's, and the wrong number inside each of 13 kinds of result is found. Whole suites: in the gate.
- **Tree:** 2b86985ac, worktree /home/yopu/Project/Perso/tsl-O1-rev-448.
- **Probes:** none of my own; by reading. The 6 mutants are the author's.
- **Commands:** `throw-free-compared`, `vitest-projects`, `translate-front-free-guard`: 36 passed.
- **By the author, not repeated by me:** the whole run (9,172 functions, on main 04e5b693d), the static steps.
- **Not run by me:** `pnpm check`, whole suites, the whole run on this base. The gate's check `throw-free` has to repeat it, since a bound, rows and the base changed after it.
- **Limits:** not seen are `-0` for `0`, one fraction for another, a missing key for one that holds `undefined` (the model has one value for each pair), and a key of Node's record that its type does not name.
- **Recordings, regenerated artifacts, flakes, baseline-only:** one recording, of the fixture `throw-free-compared`; the rest none.
- **Valid for:** 2b86985ac, and a move of it whose `git range-diff` shows only equal patches.

### 2026-12-30T16:20Z · obj-O1-rev-430 · review of a repair after done (head 29233bf2e)
- **Did:** review of 091b39419 and 29233bf2e on c70c08df8, approved. They change the support of the test, its fixture with one recording, and one list of names in the test. The product, the limit of 300 s and the choice of what is compared (`without`) do not change.
- **Why:** Lean's derived equality of a group of 113 types took share 1 of `throw-free` over its limit. The equality of each type is written out now.
- **Can a difference be hidden now?** No way found. A record compares every field of its declaration, in the spelling and from the list that the translator writes the structure from (`structureFields`, `projName`). A union has one line for each variant and says `false` for two different ones; a variant without a line is an error of Lean ("Missing cases", tried), and so is a type without an equality. Two declarations share an equality only when they are one Lean type.
- **Acceptance:** as before; each 7 made an 8 is found in the three new rows too. Whole suites: in the gate.
- **Tree:** 29233bf2e, worktree /home/yopu/Project/Perso/tsl-O1-rev-430.
- **Probes:** a mutual group in this pattern, written by hand in Lean: equal, different three levels down, and different variants are told apart.
- **Commands:** `throw-free-compared`, `value-printer-guard`, `gate-table`, `vitest-projects`, `translate-front-free-guard`, `source-rows-guard`: 189 passed.
- **By the author, not repeated by me:** share 1 asked anew, green in 164 s on the first state of 091b39419; the deliberate mistakes.
- **Not run by me:** `pnpm check`, whole suites, the static steps, the six shares. The gate's `throw-free` has to be green on the round with 29233bf2e.
- **Limits:** a union of one variant that needs a written equality would be an error of Lean ("Redundant alternative"): loud, and nothing is hidden. The limits of the entry above stay.
- **Recordings, regenerated artifacts, flakes, baseline-only:** one recording, of the fixture; the rest none.
- **Valid for:** 29233bf2e, and a move of it whose `git range-diff` shows only equal patches.
