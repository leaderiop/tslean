---
id: T-P6-876
title: "What the files of a compared Effect release load is kept with ts-lean, and not read in each process"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-02T05:20Z
size: S
priority: critical-path
depends_on: [T-P6-847]
human_gate: null
touches:
  - "packages/front/src/lower/loads-the-project.ts"
  - "packages/front/src/lower/effect-loads.json"
  - "packages/front/test/effect-loads.test.ts"
  - "packages/front/test/cycle-outside.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "packages/front/test/support/effect-loads.ts"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/gen-effect-loads.mjs"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-876 — What the files of a compared Effect release load is kept with ts-lean

> **Filed 2027-01-02 under PROTOCOL §16** (O5) by obj-O5, on the order of the coordinator, by way of landing place 1.

## Goal
The first extraction of a process takes at most 0.1 s of processor time more than on main 07528d2d5, the main before T-P6-847.

## Why
T-P6-847 reads the code of the packages behind an import. For Effect that is 203 files with 4.6 MB, read as words once in each process. By processor time the first extraction of `panic-match` takes 1.13 to 1.19 s with it against 0.59 to 0.60 s without, and each test process that extracts a program with Effect pays that.

## Instructions
1. Keep for each file of the installed release of Effect, 4.0.0-rc.117, what the reader says of it, by the SHA-256 of the file's text. Not for 4.1.2 and 4.2.3, which are compared too: they are not installed here, so no row could tell whether their answers are still those of the reader.
2. A text with such a digest gets that answer. Any other text is read as before: a changed file, another release, another package. No name, version or folder decides.
3. A script makes the table from the installed releases, and a row makes it anew and compares, so a change of the reader cannot leave an old answer.

## Acceptance criteria
- [ ] One changed file of Effect is noticed: a row, red without the digest → exit 0
- [ ] The table equals what the reader says of every file of the installed release → exit 0
- [ ] The first extraction of `panic-match` takes at most 0.1 s of processor time more than on 07528d2d5; seconds and instructions in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A store on the disk of the user.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
