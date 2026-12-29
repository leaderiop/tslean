---
id: T-P6-573
title: "The functions that claim to throw nothing are compared with Node where a value can be compared"
phase: P6
lane: drt
status: done
owner: obj-O7
claimed_at: 2026-12-29
size: M
priority: normal
depends_on: [T-P6-322]
human_gate: null
touches:
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/support/throw-free.ts"
  - "scripts/throw-free.mjs"
  - "packages/translate/test/fixtures/throw-free-compared/**"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
  - "packages/translate/test/support/throw-rules.ts"
  - "packages/translate/test/support/throw-free-shares.ts"
  - "packages/translate/test/throw-free-programs-*.test.ts"
  - "packages/translate/test/fixtures/throw-free-rules/**"
  - "packages/tsir/src/builtins/throws.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-table.test.ts"
  - "packages/front/test/support/throw-rules.ts"
  - "packages/front/test/throw-free-rules.test.ts"
  - "packages/translate/test/support/recorded-programs.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-573 — The functions that throw nothing, compared

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order (objective O5).

## Goal
The next reading of these functions is a run: a false claim that a function throws nothing fails a test.

## Why
Since T-P6-322, 646 functions of our programs say that they throw nothing. 338 of them are named by no test that compares Lean with Node (counted from the stored DRT report and the test texts). obj-O7 read all 338 and found no false claim; nothing keeps it so.

## Instructions
1. List them from the recordings of today, not from the count above: the statement says that nothing is thrown, and no comparison runs the function.
2. Give each whose arguments and result can be written as values a comparison with Node, generated from its type. A thrown error in Node is a failure unless a stated assumption covers it (`a:nonNull`, recursion depth, accessors and Proxies).
3. For a function that calls an opaque library function (218 of the 338), run Node for the throw alone.
4. A function that has neither is listed with its reason, and the list may only get shorter.

## Acceptance criteria
- [x] The number compared by value, compared for the throw alone, and listed adds up to the number of step 1.
- [x] A function that is made to throw in the model or in Node fails the test.
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T00:22Z · obj-O7 · todo → in-progress
- Branch `tsl/T-P6-573-throw-free`, worktree /home/yopu/Project/Perso/tsl-O7-573. Counted from the recordings of today: 11,432 functions of files in the repository say that they throw nothing, 8,402 of them exported and translated. The 646 and 338 above were only those whose claim T-P6-322 changed.

### 2026-12-29T02:17Z · obj-O7 · in-progress → review
- Branch `tsl/T-P6-573-throw-free`, head 586e31fc0, on 0bd379630; worktree /home/yopu/Project/Perso/tsl-O7-573. No file of `packages/*/src` is changed.
- `scripts/throw-free.mjs` takes every exported and translated function of the recorded programs that says it throws nothing, makes five calls from the types of its parameters, and runs each in Node and in Lean. Where Node throws, the model has to fail.
- **Whole run on this head** (seed 573, about 25 minutes, exit 0): 8,619 functions = 5,886 by value + 1,314 for the throw alone + 1,419 not compared. 26,319 calls as Node, 5,990 where the model fails, **no call where Lean has a value and Node throws, and none with another value**. The run before it showed 7 faults, all of the harness or of what Lean cannot be asked:
  - 2 (`t427.ts#found`, `#viaFilter`): a false predicate lets `"b"` through as an `"a"`. Lean gives `"b"`, as Node does; the harness demanded a stop. It now compares that value (the program `claimedTexts` holds it).
  - 5 (`byExternal`, `bangFind`, `bangPlain`, `chainFind`, `chainFindD`): `x!` throws in Node before `toString` of a number, which has no body in Lean, so nothing can be asked. Read by hand in the Lean text: a `getDM` that fails in the model stands before that call in each, under the assumption `a:nonNull`. In `byExternal` the value of the `!` comes from a library function without a body as well.
- **The list that only gets shorter**: `not-compared.json`, 444 functions with a reason that the run causes (they end the stack, do not end, do not load, give what has no copy, are not exported as a function, and the five above). A new one is a fault; one that is compared by now is named, and `--write` takes it out. The other 980 have a type without a value that can be written down (a function, a `Date`, `null` in an option); the reason follows from the type, so they are counted and not listed.
- The test (4, about 20 s) runs one small program with each case, and makes five false claims, each of which is found: a function that throws, one that throws where Lean cannot be asked, two with another value, and one with a value where Node throws. Seven mutants of the harness by hand: all killed.
- The four questions of the coordinator (who relies on the claim, the 111, `byExternal`, the four wide calls) led to T-P6-592 and T-P6-593; the answers are in those tasks.
- `source-readers`, `guards`, `static-steps` and `source-rows` of the gate were green; the first once more after its only finding was repaired (the test wrote its copy of a module into the repository).
- Not done: `pnpm check`, and the whole suites. The whole run is by hand. No gate starts it.

### 2026-12-29T02:40Z · obj-O7 · review → in-progress (head 692600317, written and NOT run)
- The review of 9620b3a2e found rules of the harness that could hide a false claim later (none is hidden in the rows of today), and the coordinator asked that the comparison starts by itself. Both are written on 692600317, on 54852dab4. **Nothing of it has run, not even the types**: a quiet window is on.
- **Findings of the review.** 1: the list excuses the one reason it names; a call with another value counts for a listed function too (`judge`, with rows). A stack that ends and a call that runs out of time are one reason. 2: each call that Node answers is compared; a function is listed only when Node answers none. 3: a function for which the model fails at every call is a group of its own, after 40 more calls with other values. 4: a result without a copy is run once more without the result, so its throw is compared.
- **(a) Sample**: `fixtures/throw-free-rules`, a function for each rule by which a function throws nothing. The rules, where they stand and the function for each are `RULES` in `test/support/throw-rules.ts`. A new kind in the catalogue is an error of the types there; a call that throws nothing by no rule of the table makes the test red.
- **(b) Whole**: six shares, `throw-free-programs-<n>.test.ts`. With `TSL_TEST_FRESH=1` they compare every recorded program, else one small one each.
- **(c) Gate**: the check `throw-free`, for a change of the analyses, the catalogue, the Lean library or the checks of the claims.
- Cost, from the whole run before these changes, Lean answers not kept: 22.7 minutes of one core.
- Left to do: the recording of the sample, all runs, a shorter list, the numbers again. 894 functions are compared for the throw alone since their result (mostly a record) has no term that Lean compares: that reason is not removed here.

### 2026-12-29T09:47Z — in-progress → review [obj-O7]
- **Head:** ab15b15ff on `tsl/T-P6-573-throw-free`, its commits on main (4ee26888f, with gate B and T-P6-591), worktree `/home/yopu/Project/Perso/tsl-O7-573`. All that the entry before calls written and not run has run now.
- **Whole run on this main** (seed 573): 8,890 functions = 5,990 by value + 264 where the model fails at every call + 1,532 for the throw alone + 1,104 not compared. 23,413 calls as Node, 13,013 fail in the model, 4,858 without a throw in either. **No call where Lean has a value and Node throws, and none with another value.**
- **The list:** 128 functions instead of 444. 147 whose result has no copy are compared for the throw now; 169 of the 182 that did not end have calls that Node answers, which count since the review. Left: 60 not exported as a function, 50 that do not load, 13 that do not end, 5 that throw in Node where Lean cannot be asked.
- **It starts by itself.** (a) Every suite: one small program for each of six shares, 5 s together, and the small programs of `throw-free-compared` (about 40 s with a load of 30). (b) The daily complete run of main (`TSL_TEST_FRESH=1`): everything. (c) The check `throw-free` of the gate.
- **Cost of (b)** with Lean asked again: 1,678 s of processor time, 12 minutes with 2 workers on a machine with a load of 30; by calculation about 7 minutes with 4. With kept answers of Lean 2 minutes with 2 workers, which is what (c) costs when few programs changed.
- **Moved:** the table of the rules is in `packages/front/test/support/throw-rules.ts` with its test `packages/front/test/throw-free-rules.test.ts`. The guard refused it in the translator's tests, since it loads the front end. The test there also asks every call of all recorded programs for its rule.
- **The sample** has other programs for four rules: the ones written before were refused or took another rule. `replaced`, `parted`, `sorted`, `fromTable`, and `chosen` calls a constant that is one function.
- **Ran:** types; 103 rows in the 11 files it touches and the guards; `source-readers`, `guards`, `static-steps`, `source-rows`, `test-lists`, `plan-state` of the gate. `recorded-tsir` was green before the last commit, which renames one recording.
- **Not done:** mistakes made by hand in the rules added since the last review (the longer limit, the group of the greatest size, the table of the rules); the gate.
- **Load:** with a load of 30 and the old list the whole run was red with one thing only, the 147 names that had to leave the list. With the new list it ran once, green, with a load of 6; not yet under load. A function that ends only on a quiet machine gets 10 s once before it is a fault.

### 2026-12-29T10:33Z · obj-O1-rev-262 · review → done
- Approved: 2c5a24722. The review began at ab15b15ff.
- **Findings, all repaired by the author.** 1: a throw whose value has no copy was silent as soon as another call answered; now every call without an answer needs its place on the list, but for one that does not end. 2: "Invalid array length" was always taken for the greatest size, though `Array.from` throws it as an ordinary error; only the list excuses it now, function by function (`upTo` alone). 3: the gate did not ask for the comparison on a change of `packages/front/src/registry/`. 4: the example `grown` was not on the list, so the whole run on 35f9d4bf8 was red. 5: `--write` took off what only the load had changed.
- **Whole runs of mine**, Lean answers kept. ab15b15ff, quiet: 8,890 = 5,990 + 264 + 1,532 + 1,104, no fault. 35f9d4bf8, load 41 to 61: 8,892 = 5,990 + 264 + 1,533 + 1,105, the one fault of finding 4; besides the two new examples only `upTo` answered differently. So the shorter list holds under load. On 2c5a24722 I ran the programs of the two fixtures (39 functions, no fault), not the whole again.
- **The rules:** 30 functions of mine that throw without a call of the program (a default value, a getter, a frozen list, `new Array(n)`, a bigint divided, a late constant and others) are each refused, say that they throw, or are compared.
- **Mistakes by hand:** 7 of mine on 35f9d4bf8 (6 red; `gone` beside another reason lives and is harmless, since `wrong` names it) and 8 on 2c5a24722 (7 red). "Throws taken as model" lives: a function that says it throws nothing and has a `throw` in Lean does not build, which is a fault by itself. The author's other 5 of the last round that I saw end are red. "The text limit is a throw" was not finished: Lean builds the text of 2 ** 30 letters and held 11 GiB.
- **The conditions of the coordinator** are met: a sample with each rule in every suite, the whole in the daily run, the row in the gate.
- **Ran on 2c5a24722:** the 9 files `throw-free-*` and `gate-table`, 61 green; types 0. Not run: the gate, `pnpm check` (the sentinel's, PROTOCOL §9.2).
- **To know:** a change of the front end elsewhere (`lower/`) does not start the check; the daily run finds a false claim from there.
