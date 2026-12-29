---
id: T-P6-658
title: "The arguments of a call are checked for optional fields in a time that grows with their number"
phase: P6
lane: front
status: claimed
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
