---
id: T-P6-768
title: "A long list in the comparison with Node stands at Lean's limit: the same text was green once and red once"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T06:32Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/support/throw-free-library.ts"
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/throw-free-compared.test.ts"
  - "packages/translate/test/value-printer.test.ts"
  - "packages/translate/test/fixtures/throw-free-compared/**"
  - "packages/translate/test/recorded/requests/translate/throw-free-compared.json"
  - ".reports/tsl/drt/mutation.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-768 — A long list in the comparison with Node stands at Lean's limit

> **Filed under PROTOCOL §16** (O7). Found by landing place 2 in the hold of T-P6-763.

## Goal
Whether the comparison of a function with Node gets an answer from Lean does not depend on how near its text stands to a limit of Lean.

## Why
- `joinedList` of `fixtures/literal-of-many-elements/refused.ts` joins a list with one of 3,000 numbers. The comparison (T-P6-573, T-P6-705) writes that list three times into one Lean definition: what the library got, what it gave, and the result.
- Lean answered this text at 04:26 on 2026-12-31, and refused the very same text at 07:10 with `maximum number of heartbeats (200000)` in its compiler. T-P6-763 only had the question asked anew.

## Scope
1. The long values of a comparison are divided over definitions of their own, each far from the limit. The limit is not raised and the program is not made shorter.
2. The other functions whose comparison needs more than half of the limit are found.

## Acceptance criteria
- [ ] `joinedList` is compared, with every definition under half of Lean's limit.
- [ ] A row: one element of a long list that differs is red, in the result, in what the library got and in what it gave.
- [ ] The six whole shares are green, and with half of the limit too; what is still over it is named here.
