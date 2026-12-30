---
id: T-P6-597
title: "A function whose result is a record is compared with Node by its value, not only for whether it throws"
phase: P6
lane: drt
status: claimed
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
- [ ] The number of functions compared for the throw alone because of their result, with the reason for each kind of type that is left.
- [ ] A row where one field of a result is wrong, and the comparison finds it.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
