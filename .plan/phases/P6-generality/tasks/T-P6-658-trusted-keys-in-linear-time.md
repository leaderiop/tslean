---
id: T-P6-658
title: "The arguments of a call are checked for optional fields in a time that grows with their number"
phase: P6
lane: front
status: review
owner: obj-O7
claimed_at: 2026-12-29T23:17Z
size: S
priority: normal
depends_on: [T-P6-652]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/trusted-keys-cost.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
---

# T-P6-658 — `trustedKeys` in linear time

> **Filed 2026-12-29 under PROTOCOL §16** (O7) by obj-O7 on the coordinator's order. Found by a7fb9eca0ca867727 with T-P6-256.

## Goal
`trustedKeys` (`packages/front/src/ownership/exact.ts`) takes a time that grows with the number of arguments of a call, and gives the same answer.

## Why
As soon as some record of the program has an optional field, it compares the arguments of a call two by two. A program with calls of 3,000 to 10,000 arguments took more than 7 minutes. It was ended, so the full time is not known. Only time: no wrong result was seen.

To see it: on fc6cc785d (tsl/T-P6-256) write `"files": ["input.ts", "calls.ts", "refused.ts"]` into `packages/translate/test/fixtures/literal-of-many-elements/tsconfig.json` and extract that program. The loop is `for from of given for to of […]`.

## Instructions
1. First look in the profile of T-P6-649 whether this is part of its cause (`packages/translate/test/fixtures` as one program has many records with optional fields). If it is, tell the coordinator: then this task moves up.
2. obj-O7 does it after T-P6-635, 636, 652 and 649.

## Acceptance criteria
- [ ] A row counts the comparisons for two sizes of a call and is red when they grow worse than about linearly (no limit of time)
- [ ] The recorded TSIR and the entries are the same bytes as before, over all our programs
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T23:38Z · obj-O7 · claimed → review
- **Did:** branch `tsl/T-P6-658` on the stack 6f11e582d. In `trustedKeys` it is counted once for each call how many of its operands allow a name with `undefined`, and how many may be anything. Each operand and the result then look up their own names. One type in memory counts as one operand and claims nothing at itself, as before.
- **The program of the task** (`literal-of-many-elements` with its three files): 44 s, nothing refused, at a load of 65; more than 7 minutes before. In the profile the most is waiting for TypeScript, and `trustedKeys` is not among the first 14 functions.
- **Rows**, `packages/front/test/trusted-keys-cost.test.ts`: all calls of the front end for 300 and 600 arguments (3.3 times as many with the old code, less than 2.2 asked now); and three about the answer, which the old code passes too.
- **Same answer:** 0 of 743 programs changed (6f11e582d to 733565279, both sides run). The old and the new formula, copied into a script, agree on 500,000 random calls, 154,639 of them with a claim.
- **Mistakes planted:** found by the new rows: an operand counted at itself, one always left out, only the result asked. Found by `marked-optional-at-open-union.test.ts`: the result forgotten, `loose` not counted.
- **Not found by any row:** `any` not counted. In every program I tried, an operand with `unknown` in it is refused before (TSL-E101, TSL-E305). Only the random comparison holds that branch.
- **Seen and not changed:** `lower/call-flows.ts` looks for each argument with a `find` over all lowered operands (180,300 small calls for 600 arguments). It is not in `touches` and was no part of the time that I could see.
- **Instruction 1** (is it a part of the cause of T-P6-649): not known. A run of the whole package with a profile is queued.
- **Commands** on 733565279: static steps green; 41 test files of the front end about ownership and open unions, 4,316 of 4,316; type checks ok.
- **Next:** review.
