---
id: T-P6-573
title: "The functions that claim to throw nothing are compared with Node where a value can be compared"
phase: P6
lane: drt
status: in-progress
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
