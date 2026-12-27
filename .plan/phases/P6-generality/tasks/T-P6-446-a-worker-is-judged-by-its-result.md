---
id: T-P6-446
title: "The census reads a line of the TypeScript server as a failed module, and a worker that was killed as a property of the module"
phase: P6
lane: process
status: claimed
owner: obj-O1-rev-430
claimed_at: 2026-12-27T22:39Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/worker-result.mjs"
  - "scripts/tsl-census.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "scripts/bench-front.mjs"
  - "scripts/check-determinism.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/qadi-snapshot.mjs"
  - "scripts/check-steps/14-determinism.mjs"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "tests/worker-result.test.ts"
  - "tests/step-record.test.ts"
  - "vitest.config.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P6-446 — A worker is judged by its exit code and its result

> **Filed 2026-12-27T22:39Z under PROTOCOL §16** by obj-O1-rev-430, on the coordinator's order; found by the reviewer of T-P6-411 (line of O9, 4104d46b2).

## Goal
A census says of a module only what the module did. A worker that something else ended stops the census, with the cause.

## Why
`scripts/tsl-census.mjs` counts a worker as failed when its stderr holds `context canceled`. The TypeScript 7 server writes that line at the end of good runs too: 1 of 200 workers. A replay has 73 workers, so check-step 71 can be red for no change. A worker that a signal, the memory or the time limit ended is written as `extraction-failed`, which is a statement about the module.

## Read first
- `scripts/tsl-census.mjs`: `frontCensus`, `measureQadiTimings`, the worker mode
- `scripts/lib/qadi-snapshot.mjs`: `abortIfInterrupted`

## Instructions
1. One place judges a worker: by its exit code and a complete result, never by a line on stderr. An incomplete or missing result is red.
2. A worker ended by a signal, by memory or by the time limit stops the census: the line names the module and the cause, and no file is written. The same holds when the TypeScript server below the worker was killed.
3. Every script that starts the TypeScript server or a worker uses that place.
4. The log of a failed worker has its exit code, signal and stderr.

## Acceptance criteria
- [ ] Rows: a good run with the line; a killed worker; a killed server; a time-out; exit 0 without a result; a real extraction failure
- [ ] Each row fails without its part of the repair
- [ ] No recorded census changes
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
