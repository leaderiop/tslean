---
id: T-P6-704
title: "The comparison of all recorded programs with Node hands in functions, and compares the calls they get"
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
  - "packages/translate/test/support/throw-free-results.ts"
  - "packages/translate/test/support/throw-free-given.ts"
  - "packages/translate/test/recorded/**"
  - "scripts/throw-free.mjs"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/*"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-704 — Functions handed in by the comparison with Node

> **Filed 2026-12-30 under PROTOCOL §16** (O5) by obj-O5, by order of the coordinator. Found in T-P6-597.

## Goal
A recorded function that takes a function, or an object that holds one, is compared with Node like the others: its value, its throw, and the order and the arguments of the calls that it makes.

## Why
On main 04e5b693d, 283 of 9,172 functions are not compared, because no function can be handed to Node. How a function that is handed in is called is what T-P6-291 and T-P6-698 changed in the emission.
`tsl drt` hands functions in already (T-P6-610, `packages/drt/src/handed.ts`, `TsLean.Oracle.callback`): three answers, picked by a number of the arguments. It does not see how often and in which order they are called, nor what happens when one throws (`notComparedOf` in `packages/drt/src/as-called.ts`).

## Instructions
1. Draw a function as a finite table: arguments to result, one default result, and now and then a throw. Build the same table in Lean and in Node. Use what `handed.ts` has, where it fits.
2. Compare value, throw, and the list of calls with their arguments, in order. Say how the model's calls are seen; where the emitted type leaves no room for a record or a throw, count the function by that reason and do not call it compared.
3. A function inside a record, a list or a class field is drawn as well.
4. Look through the 269 functions whose model stops at every call that was tried, one by one or by a rule, and list each that stops where Node gives a value and nothing false was claimed. 246 of them are in the fixtures `unsound-programs`, `contradicting-constants`, `text-cast-to-a-tag` and `field-added-by-predicate`.
5. Measure what it costs in the daily run (check `throw-free`), with `TSL_TEST_FRESH=1` and `TSL_LEAN_PROBE_CACHE=off`, before and after. For T-P6-597 share 1 took 455 s before and 374 s after.

## Acceptance criteria
- [x] The handoff has the 283 by result: compared by value, compared in part and why, not compared and why.
- [x] A row each for: a wrong argument, a wrong order, one call too many, one too few, and a throw of the function that was handed in. A mutant of each is killed.
- [x] The list of step 4 stands in the handoff; each entry that is a fault has a task.
- [x] Each difference from Node that is found is repaired or has a task.
- [x] The cost of the daily run, before and after, stands in the handoff.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T20:45Z · obj-O5 · claimed → review
- Did: `packages/translate/test/support/throw-free-given.ts` (new) hands functions to Node and Lean, also inside a record, a list or an answer. In Node such a function picks one of its drawn answers by its arguments, or throws; its calls are recorded in order. In Lean it is the table of that record. `throw-free.ts` and `throw-free-results.ts` use it. Beside it: functions that call each other are compared by value; a union of one member has an equality that Lean takes; a function that always stops is called once more with the texts of its own program.
- **The 283 by result:** 247 by value, with 985 calls compared in order; 15 without the value, their result has no copy (10 calls); 12 without the value, their result is `void` (51 calls); 1 without the value, its result holds a function (`viaMapField`); 1 for its throw alone, it reaches a library function without a body (`movedFunctions`); 4 not compared, the function they are given is `async` (`giveAsync`, `h23w`, `zg`, `y4`); 3 not compared, Node does not load their file (`ownAcrossCall`, `voidDropped`, `apply`; in `not-compared.json`).
- **All recorded programs:** 9368 functions: 8618 by value, 607 for the throw alone, 143 not compared. No value and no call differs from Node. Run in four parts on 9f0855c98, on the base b8f688afc; it found one thing, `apply` missing from the list, which is entered. Not repeated on main edfc0899f, where only share 1 ran, green; the daily run covers the others.
- **What is not seen:** the model's function has no state, so a second call with EQUAL arguments is not visible there: the calls compared are the distinct ones. "Once more" is seen when the arguments differ.
- **The 269 whose model stopped at every call**, looked through by rule and one by one: 6 stop where Node gives a value and nothing false was claimed, each at a limit that the spec states: `localHour`, `parseTime`, `staticParse`, `fromIso` in `date-string-parse` (texts outside the standard format), `idxFrac`, `incFrac` in `frac-search` (a fraction as an index). 36 where Node throws, or gives what the type excludes. 225 with a false claim in the source, about 20 of them only by an unsound rule of TypeScript. 2 (`lists`, `optional` in `shared-types/deep.ts`) no longer stop. No wrong stop, so no task is filed. With the texts of the program 79 of the 269 give a value now, `localHour`, `parseTime` and `staticParse` among them; 190 still stop at every call.
- **Of the 391 that reached a library function without a body** 51 are compared by value and 2 are `void`; 338 stay for T-P6-705.
- **Cost in the daily run, share 1,** `TSL_TEST_FRESH=1`, `TSL_LEAN_PROBE_CACHE=off`, one run each: on main edfc0899f 15 min 6 s of processor time, 16 min 41 s by the clock; on 426553201 12 min 49 s and 11 min 11 s. The load at the start was 88 and 42, so this shows no rise, and it does not show a gain. The other five shares were not measured.
- Acceptance, on 426553201: `npx vitest run packages/translate/test/throw-free-compared.test.ts` exit 0, 23 passed; `throw-free-programs-1.test.ts` exit 0; static-steps, guards, source-readers, source-rows, test-lists exit 0; `check-gate-readers.mjs --any --since 0` exit 0. After it only comments of `scripts/throw-free.mjs` and this file change. `pnpm check` not run (§9.2).
- Baseline-only: no
- Probes: 14 mistakes made by hand, all killed: 11 at once, `calls-of-no-value` and `thrown-not-wanted` after a new row each, `a-given-throw-counts` with its repair. They weaken the comparison: `argument-not-asked` (the argument), `any-next-call` (order), `unknown-call-stops` and `other-call-ends-too` (a call that Node did not make, or not yet), `never-throws` (the throw), and nine others.
- The five kinds of the second criterion are planted in the emitted Lean of the fixture instead, and the row "is found when it hands over another argument, calls in another order, once more or once less, or catches what was thrown" finds each: another argument (`argument`, `rest`, `told` …), another order (`inOrder`, `ofTwo`), one call more (`oneMore`), one less (`oneFewer`), a throw that is another or is caught (`thrown`, `caught`, `Made.asked`).
- Regenerated artifacts: the recording of `throw-free-compared`; no corpus file
- Flakes: none
- Deviations: none
- Open: T-P6-705 (338 functions with a library function without a body)
- Next: a function whose file Node does not load needs its entry in `not-compared.json`.

### 2026-12-30T22:40Z · obj-O5 · review → review (after the first look of obj-O1-rev-430)
- **Row for an argument that is not of its type:** `notOfItsType` hands over a text through a cast; its call is compared for the throw alone, with that reason. The mistake that takes such an argument for one without a copy is killed by it (the reviewer's fifth; before, nothing noticed it).
- **What a definition reaches** is walked from each definition anew. Before, `reaches` kept "no" for a function of a circle that was still being looked at.
- **Two limits that the entry above does not name:** only the first 8 distinct calls are compared in their order (`ORDERED`), the later ones as a set. An argument without a copy (a function, a `void`) is not compared, so two calls that differ only there count as one.

### 2026-12-30T23:37Z · obj-O5 · review → review (on main with T-P6-680 and T-P6-354)
- Did: moved onto main ed19a8663; the recording is made again (its list has six programs, `shared-types/cycle` of T-P6-680 among them). No code of this task changed since b2e3e421a.
- **All recorded programs, on 2266e3cd7:** 9398 functions: 8647 by value, 608 for the throw alone, 143 not compared. No value and no call differs from Node. Against 8618 / 607 / 143: none of the 9368 functions changes its group or its reason. The 30 new ones: 26 of `one-lean-type` and 3 of `declaration-too-large` by value, which are from main, and `notOfItsType` of the fixture for the throw alone.
- Acceptance, on 2266e3cd7 (tree 2b64b98b0), by `scripts/low.mjs`: the six `throw-free-programs-<n>.test.ts` with `TSL_TEST_FRESH=1`: 1 to 5 exit 0 in the first run. 6 was red there and exit 0 in a run of its own (next line). `throw-free-compared.test.ts` whole, static-steps, guards, source-readers, source-rows and test-lists exit 0; `check-gate-readers.mjs --any --since 0` exit 0, 1226 of 1227 test files have a record that counts. The six shares ran before the recording was committed, with the same files. `pnpm check` not run (§9.2).
- **Why share 6 was red:** `field-added-by-predicate` has an enum, so Node gets a plain copy of it in the temporary directory. The copy links only the nearest `node_modules`, that of `packages/translate`, which has no `effect`. With `TMPDIR=/tmp` Node finds none; inside the worktree, where the gate puts it, Node finds that of the root. The fault is of main (T-P6-573), and T-P6-705 repairs it, which changes the same file.
- **No row covers the repair of `reaches`** (each definition is walked anew). It was found by reading, and no mistake was tried on it.
- Open: T-P6-705
- Next: run the shares with a `TMPDIR` inside the worktree until T-P6-705 is on main.

### 2026-12-30T23:45Z · obj-O1-rev-262 · review → done
- **Did:** read the comparison, the functions handed in, their test and the fixture, approved. obj-O1-rev-430 had accepted b2e3e421a by reading; since then the code differs only by what came from T-P6-680.
- **What it says:** a function handed in answers by its arguments or throws, and Lean gets the table of the calls that Node made. A call that is not in the table ends without a result, so one that Lean makes and Node does not is a fault, not a stop. The order is asked call by call, for the first 8.
- **Found in the review, repaired by the author:** the list of the recording had lost `shared-types/cycle` in the rebase, which the row of T-P6-680 reads. It is back, with a new recording.
- **Limits, named in the entries above:** a second call with equal arguments is not seen; from the ninth distinct call on the order is not compared; an argument without a copy is not compared. No row covers the repair of `reaches`; I read it: the walk from each definition ends, and it cannot answer "no" for a circle that it has not finished.
- **By the author, not repeated:** the six shares (9398 functions: 8647 / 608 / 143, no difference), of which share 6 is green in its second run, with a temporary directory inside the worktree; the mistakes made by hand.
- **Run by me** on 79e2722d6: `throw-free-compared.test.ts` 24 of 24; `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **Not run:** `pnpm check`, whole suites. Whole suites: in the gate.
