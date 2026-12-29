---
id: T-P6-573
title: "The functions that claim to throw nothing are compared with Node where a value can be compared"
phase: P6
lane: drt
status: review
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
- [ ] The number compared by value, compared for the throw alone, and listed adds up to the number of step 1.
- [ ] A function that is made to throw in the model or in Node fails the test.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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
