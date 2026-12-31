---
id: T-P6-795
title: "The recorder of the TSIR keeps one TypeScript process for many programs"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-31T21:17Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/record-tsir.mjs"
  - "scripts/lib/kept-typescript.mjs"
  - "packages/front/test/support/kept-checker.ts"
  - "tests/record-tsir.test.ts"
  - "tests/kept-typescript.test.ts"
  - "tests/source-rows-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-795 — The recorder of the TSIR keeps one TypeScript process for many programs

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's yes to the measured proposal.

## Goal

`record-tsir.mjs` starts no TypeScript process for a program that can use the one before it.

## Why

`record-tsir.mjs` ran 192 times on 2026-12-31 (00:00 to 20:30) and took 60,100 s of processor time. About half of a run is TypeScript, which starts again for each of the 598 programs and reads the same libraries each time. With one process for all, 75 programs took 26 s instead of 48 s, and gave the same bytes.

## Plan

1. Each worker keeps one TypeScript process. Every program gets a new checker, and only what was parsed is shared, as in `packages/front/test/support/kept-checker.ts`.
2. A process serves programs of the same compiler options, the same resolution and the same roots. Another program gets its own.
3. A worker whose process throws or runs short of memory starts a new one and names the program.
4. The check of main (`tests/recorded-tsir-fresh-*.test.ts`) keeps one process for each program and compares.

## Acceptance

- [ ] All recordings are the same byte for byte in both ways, and in reversed order
- [ ] A test shows that programs with other options, another resolution or other roots do not share a process
- [ ] A test shows that a worker whose process ended starts a new one and names the program
- [ ] A test shows that the check of main starts one process for each program
- [ ] The handoff has the highest memory of a worker, both ways

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
