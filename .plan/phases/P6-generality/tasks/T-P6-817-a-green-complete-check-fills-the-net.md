---
id: T-P6-817
title: "A green complete check fills the net, so main reuses again for 36 hours"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2027-01-01T09:46Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/net.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/net.mjs"
  - "scripts/run-check.mjs"
  - "tests/net.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-commands.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-817 — A green complete check fills the net, so main reuses again for 36 hours

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator. It amends T-P6-749 and T-P6-791.

## Goal

Main compares all records about once in 36 hours, as T-P6-749 decided, and not every 6 hours.

## Why

The check of main reuses nothing when the net has not been full for 36 hours. The net has never been noted as full: three green complete checks in a row missed it, and after the pause of 6 hours the next one came. Each takes one to two hours and about 34,000 s of processor time.

| Complete check | Ended | Records compared, wrong | Files without a usable record |
|---|---|---|---|
| 7a4aca026 | 12-31 14:36 | 1,154, 0 | 96 |
| f9120ec8a | 12-31 20:59 | 1,232, 0 | 22 not compared or without one |
| 24a358019 | 01-01 05:01 | 1,246, 0 | 47, and 46 may |

The small parts, which should fill the net, start only while no landing runs, and there was always one. Their right of way begins when a file has waited 36 hours, and then the complete check is due already.

## Plan

1. A green complete check fills the net, however many files had no usable record. These go on the list of the files that run in every check until a comparison held (T-P6-791). Green and complete means: each test file ran in that one check, on one commit, and the check ended with 0. A file that was green only in the repeat of the red ones is not noted as compared.
2. The list is printed with its number in every check. Who is on it for more than 48 hours is named with the reason. When it is longer than a tenth of all files (and than 46), the net is not full.
3. A wrong record, and an old one that did not hold, keep the net open as before. The parts keep their limit of 46.
4. The parts may start beside a landing 30 hours after the net was last full, at low weight and giving way as before.

## Acceptance

- [ ] Rows: each condition of a green complete check alone; a wrong record; an old record that did not hold; the list, its number, its names after 48 hours, its bound
- [ ] What the new rule would have said of the last three complete checks, by their logs and the real `net.json`
- [ ] The cost of the parts beside a landing, a day
- [ ] T-P6-749 and the PROTOCOL say the new rule

## Handoff log
