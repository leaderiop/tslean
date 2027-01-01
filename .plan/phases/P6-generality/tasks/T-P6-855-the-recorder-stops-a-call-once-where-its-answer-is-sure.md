---
id: T-P6-855
title: "The recorder stops a call once where its answer is sure, and writes nothing down of the run's own folder"
phase: P6
lane: process
status: in-progress
owner: obj-O3
claimed_at: 2027-01-01T19:27Z
size: M
priority: critical-path
depends_on: [T-P6-850]
human_gate: null
touches:
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record.mjs"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-modules.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-855 — The recorder stops a call once where its answer is sure, and writes nothing down of the run's own folder

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, by order of the coordinator.

## Goal

The recorder costs less for each call that names a file, and the list of what a test reads stays the same as today's, or gets longer.

## Why

The recorder stops a program twice at each such call. Measured on 2027-01-01, one run each, at a load of 75 to 136: an ordinary test file takes 1.4 to 5.9 s more of processor time with it, and there are about 35,500 recorded runs a day. tests/unlinked-names.test.ts in packages/front takes 601 s in place of 201, and 858 s by the clock in place of 206: it writes and reads nearly 2 million different paths, nearly all in its own temporary folder.

## Plan

1. **One stop where the answer is sure:** `stat`, `lstat`, `statx`, `access` and opening to read, when one look finds the path, no link is on it, and it may be read. Everything else keeps its two stops: what is not there, links, writing, creating, removing, renaming, listing, starting a program, and a program behind other mounts.
2. **Nothing is written down of the folder that the recorder itself made for the run**, which is fresh and empty at its start. A link out of it and a rename across its edge are written down as today.
3. **Another way to stop**, the notification of the kernel, is tried in a private copy. When its numbers are good it replaces the way of stopping; the rules of 1 and 2 stay, and are written apart from it.
4. What the recorder cannot follow leaves the run without a record, as today.
5. All of it lands once, with a round that runs nearly everything again anyway, since the recorder is in the key of every record. Both landing places are told early.

## Acceptance

- [ ] Inside one run each record of today is compared with the new one: the eleven files of the study, then the whole front, translate and cli suites once. Any difference stops this task
- [ ] The code says why a file that vanishes between the look and the call cannot make a record lie
- [ ] A row: a file that a program outside the run puts into its folder is noticed, or the code says why it cannot be an input
- [ ] A row: each kind of call that the recorder cannot follow leaves the run without a record
- [ ] The count of a day, clock and processor apart, with the price of the one full run beside it


## Handoff log
