---
id: T-P6-823
title: "A key for the dear tests where the machine cannot change their result"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2027-01-01T11:30Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "tests/recorded-tsir-faults.test.ts"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-823 — A key for the dear tests where the machine cannot change their result

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator. Reviewer: a868d9042a7000864. Taken out of T-P6-822, whose repair lands alone.

## Goal

The dear tests without a key run again only when something changed that can change their result.

## Why

In 24 hours 2,481 runs of test files without a key took about 178,000 s. `stryker-lean-skip` ran 89 times with 15,609 s, `lean-wall` 74 times with 15,930 s, `recorded-tsir-faults` 89 times with 12,271 s, `lean-wall-reach` 62 times with 6,691 s, the `helper-ends` of the CLI 52 times with 3,013 s.

## Plan

1. A key for `recorded-tsir-faults` and the `helper-ends` of the CLI, by a waiver only where the program that asks is named and a row shows that two different answers give the same result.
2. `lean-wall` and `lean-wall-reach` are about safety. Their result depends on the machine: kernel, the program of the wall, limits. These belong in the key, or the file keeps running each time. If a fuller disk can turn a row red, there is no waiver. On the branch of T-P6-575, or after it has landed.

No row is dropped, and no limit is raised.

## Acceptance

- [ ] Each waiver: the program that asks, and a row with two answers
- [ ] The two tests of the wall: what of the machine is in their key, or why they keep running
- [ ] Price a day before and after, in the handoff
- [ ] A second count three days after the landing

The price and the second count cover the tests of T-P6-822 too.

## Handoff log

### 2027-01-01T12:49Z · a091-successor-2 · two forms of a faster tracer, tried in a private copy and left
- **No second stop for a path that was already looked at in the same way:** about 30 s of processor of 340 in kept-library. Left: another process can make and remove the path between the look of the tracer and the call, and then no record says what the program saw.
- **The tracer asks the question itself and gives the program that answer:** no such moment, but a fault would hand a program a wrong answer, and for 300,000 looks the gain was within the noise. The recorder only watches; that stays a rule (coordinator).
