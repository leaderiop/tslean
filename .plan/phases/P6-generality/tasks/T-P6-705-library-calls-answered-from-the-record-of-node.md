---
id: T-P6-705
title: "A library call without a body in Lean answers from the record of Node, so that the rest of the function is compared"
phase: P6
lane: drt
status: done
owner: obj-O5
claimed_at: 2026-12-30
size: L
priority: normal
depends_on: [T-P6-597]
human_gate: null
ccr: null
touches:
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/support/throw-free-given.ts"
  - "packages/translate/test/support/throw-free-library.ts"
  - "packages/translate/test/recorded/**"
  - "scripts/throw-free.mjs"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/*"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-705 — Library calls answered from the record of Node

> **Filed 2026-12-30 under PROTOCOL §16** (O5) by obj-O5, by order of the coordinator. Found in T-P6-597.

## Goal
A recorded function that reaches a library function without a body in Lean is compared with Node by its value too, and by the library calls that it makes.

## Why
On main 04e5b693d, 391 of 9,172 functions are compared only by whether they throw, because they reach such a function (`External.ext_…`). It is the largest group that is not compared by value. What the program does around the call is not checked there: the arguments, the use of the answer.

**Corrected 2026-12-30 (T-P6-704):** 338, not 391. The other 53 are functions that call themselves or each other: their definitions stand in a `mutual` block, where the reader did not see them, and took them for functions without a body. T-P6-704 repairs that, and compares 51 of them by value.

## Instructions
1. Node runs the function. For each call of a library function without a body, record which one it is, what it got, and what it gave or threw.
2. Lean gets, in place of the function without a body, one that answers from that record. Compare the value and the throw of the whole.
3. A call that Lean makes and Node did not make, with these arguments, is a difference and not a gap. So is a call that Node made and Lean did not, unless the model says that it leaves it out.
4. What cannot be recorded or encoded (an answer without a copy, a callback that the library calls) is counted by its reason, not passed over.
5. The product does not change: the replaced function exists only in the comparison.
6. Measure what it costs in the daily run (check `throw-free`), with `TSL_TEST_FRESH=1` and `TSL_LEAN_PROBE_CACHE=off`, before and after. The answers change the Lean text, so say also what the kept answers of Lean still save.

## Acceptance criteria
- [x] The handoff has the 338 by result: compared by value, compared in part and why, not compared and why.
- [x] A row each for: a wrong argument, a call that only Lean makes, a call that only Node makes, two calls with the same arguments and different answers, and a library call that throws. A mutant of each is killed.
- [x] Each difference from Node that is found is repaired or has a task.
- [x] The cost of the daily run, before and after, stands in the handoff.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T01:19Z · obj-O5 · claimed → review
- Did: `packages/translate/test/support/throw-free-library.ts` (new). In Node a copy of the source notes each call of a library function without a body in Lean: what it got, what its callbacks were called with and gave, what it gave or that it threw. In the Lean text of the comparison each place of such a call has a class, and its instance is the table of that record; the order of the calls is compared as in T-P6-704. `throw-free-given.ts` and `throw-free.ts` use it. The product does not change.
- **The functions that reached a library function without a body, by result:** 340 on the head of T-P6-704: the 338, and `movedFunctions` and `toLibrary`, which take functions and are called since T-P6-704. 334 are of other programs, 6 of the fixture of this test, which was changed on purpose.
  - Of the 334: 310 by value, with 1172 calls compared with those of the next line; 11 of them stop in the model at every call. 3 have the result `void`, and their calls are compared.
  - 21 for the throw alone: 13 where a false claim of a type predicate gives the library a value without the field that its type has; 3 where an operand holds a function; 3 where the library gives a list of `void` or a `void`; 1 where it gives functions; 1 where an operand is one of two regular expressions (`parted`).
- **All recorded programs, on 8f87cda18:** 9443 functions: 9004 by value (202 of them stop in the model at every call), 296 for the throw alone, 143 not compared. T-P6-704 had 8647, 608 and 143 of 9398. No value and no call differs from Node. Of those 9398 only functions of the 340 change their group. A first run on 00f4900ca found 3 functions with `forEach` that had no answer, because the text gave them another type than their declaration (`each`, `eachUnit`, `keptEachReturned`); repaired.
- **The 11 that stop at every call:** none is a wrong stop. A fraction or `-0` reaches the library, or the program adds to a fraction, which are stated limits of the model (`sameAngle`, `l01whole`, `l01list`, `l01zero`, `atan2Eq`, `viaRoll`); the source claims something false (`l01cast`, `l01constant`, `l01local`, `l01predicate`, `chainFindD`).
- **The list `not-compared.json`** loses six entries "throws in Node, and Lean cannot be asked": `chainFind`, `chainFindD`, `byExternal`, `bangFind`, `bangPlain`, `LateOrdered.isAfter`.
- **What is not seen:** the answers are Node's, so a wrong model of a library function is no subject here. As in T-P6-704, an equal call made twice counts once, and the order is compared for the first 8 distinct calls. Two answers for calls that differ in Node, but are equal in the model, are a fault only where Lean gives an answer. A program that makes more than 400 library calls is compared for the throw alone; none does.
- **Also repaired, of main (T-P6-573):** the plain copy of a program links the packages of the repository too. Before, `field-added-by-predicate` did not load in Node when `TMPDIR` was outside the worktree (T-P6-704, share 6).
- **Cost in the daily run, share 1,** `TSL_TEST_FRESH=1`, `TSL_LEAN_PROBE_CACHE=off`, one run each, one after the other: before (79e2722d6) 8 min 56 s of processor time, 11 min 23 s by the clock, load 95; after (on 0620b715b, before the rebase) 11 min 56 s and 14 min 9 s, load 86. So it costs about a third more. With the kept answers of Lean: 1 min 14 s of processor time. The other five shares were not measured alone; all six with `TSL_TEST_FRESH=1` took 11 min 54 s of processor time, with a part of the answers kept.
- Acceptance, on 8f87cda18 (tree d71e9b005; base main fab08d04e, with T-P6-704): `throw-free-compared.test.ts` exit 0, 29 passed; the six `throw-free-programs-<n>.test.ts` with `TSL_TEST_FRESH=1` exit 0, 6 passed; static-steps, guards, source-readers, source-rows, test-lists exit 0; `check-gate-readers.mjs --any --since 0` exit 0, 1233 of 1234 test files have a record that counts. After it only this file changes. `pnpm check` not run (§9.2).
- Baseline-only: no
- Probes: 14 mistakes made by hand, all killed. 11 at the first try: `wrong-argument`, `only-lean`, `only-node`, `order`, `two-answers`, `throws-as-stop`, `operand-throws`, `one-mark`, `callback-script`, `callback-unit`, `literal-operand`. 3 only after a row was added or made stricter: `nil-receiver`, `result-unit`, `near-packages-only`. The row for two answers calls the function that finds them; no program of the fixture makes two such calls.
- Regenerated artifacts: the recording of `throw-free-compared`; no corpus file
- Flakes: none
- Deviations: none
- Open: none
- Next: a new kind of operand or result that cannot be written down shows as a reason in the count of `scripts/throw-free.mjs`.

### 2026-12-31T02:55Z · obj-O5 · review → review (the finding of the review, on T-P6-683)
- Did: a call that Node makes at a place that the Lean definition does not reach is a fault that names the call. Before, it was silent: a function whose Lean text drops a library call and gives the same value was equal. `Rows.unreached` in `throw-free-given.ts`, the message in `throw-free.ts`. The row "is found when Node makes a call at a place that the Lean definition does not reach" changes `via` in the TSIR so that it calls `silent`, which makes no call. Without the new line the row is red (mistake `unreached-dropped`, killed).
- **All recorded programs with it,** on the content of 460e50319 (before the join): 9446 functions, no fault: 9007 by value (202 of them stop in the model at every call), 296 for the throw alone, 143 not compared. So no recorded program has such a call.
- **What is not seen, further to the entry above:**
  - A library call that the TSIR does not have. The places come from the TSIR, so a call that the front end leaves out has no place, and nothing asks Node about it. The value is still compared.
  - The calls of an input where Lean ends with `model`: a place that Lean does not reach is no fault there, because the model stopped before.
- **On T-P6-683:** `signOfZero` is no stop any more, so an unexpected call is marked with `unsafeNumber` and `nonIntegral`. A row tells `-0` from `0` in what the library gets and gives (`ofZero`, `ofMinusZero`). The recording is made again. `scalarTerm` comes from `scalar-terms.ts`.
- The commits before the join are one commit here; they stand on `tsl/O5-705-library-calls` (460e50319).
- Acceptance, on a7f929035 (tree 08e78120a; base 7a69be675, the approved head of T-P6-683, which was not on main yet): `throw-free-compared.test.ts` exit 0, 31 passed; the six `throw-free-programs-<n>.test.ts` with `TSL_TEST_FRESH=1` exit 0, 6 passed; static-steps, guards, source-readers, source-rows, test-lists exit 0; `check-gate-readers.mjs --any --since 0` exit 0, 1234 of 1235 test files have a record that counts. After it only this file changes. The counts of all programs were not taken again on the join. `pnpm check` not run (§9.2).
- Baseline-only: no
- Probes: `unreached-dropped`, killed (run on 460e50319). The 14 of the entry above were not run again.
- Regenerated artifacts: the recording of `throw-free-compared`; no corpus file
- Flakes: none
- Deviations: none
- Open: none
- Next: T-P6-683 lands first. If it lands with other content below `packages/`, the recording is made again.

### 2026-12-31T02:57Z · obj-O1-rev-262 · review → done
- **Approved:** a7f929035 with the entry of eea2a140e. This branch is the same two commits on 3e1dce1c6, the main with T-P6-683; its `packages/` and `lean/` are those of 7a69be675, on which the runs stand.
- **Kind of change:** local. Only the comparison of the tests changes; the product does not, so there is no wide run.
- **My finding, repaired:** a library call that Node makes at a place that the Lean definition does not reach was dropped in silence. It is a fault now that names the call, and the row with `via` and `silent` is red without it.
- **The join with T-P6-683, read against 460e50319:** `signOfZero` left the list of stops, `scalarTerm` comes from its new file, and the rows `ofZero` and `ofMinusZero` tell -0 from 0 in what the library gets and gives. The rest is the same line for line.
- **What the comparison cannot see** stands in the two handoffs. The most important: a call that the front end leaves out of the TSIR has no place, so only the value is compared there.
- **Runs, by the author on a7f929035, green:** `throw-free-compared` 31 of 31; the six shares with `TSL_TEST_FRESH=1`; `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`; `check-gate-readers --any` with 1,234 of 1,235. By me: `static-steps` on this head.
- **Not run again on the join:** the count of all programs (9,446 without a fault, on 460e50319) and the 15 mistakes by hand. The six shares compare the same programs on the join.
- **For the landing:** T-P6-683 lands first. If another task changes what the front end gives for these programs, the recording of `throw-free-compared` is checked on the join.
- Whole suites: in the gate.
