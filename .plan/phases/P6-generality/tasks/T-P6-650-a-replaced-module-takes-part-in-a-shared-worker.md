---
id: T-P6-650
title: "A test that replaces a module does not trust that nobody loaded it before in the same worker"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-29T18:57Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "tests/shadow-extractions.test.ts"
  - "tests/mutation-gate.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-650 — A replaced module takes part in a shared worker

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order, found while T-P6-638 was rebased over T-P6-634. Critical, because it can turn main and every gate red without a fault in the code. Reviewer: a868d9042a7000864.

## Goal
What a test file replaces takes part whatever its worker has loaded before, and does not stay for the next file.

## Why
Test files share a worker (`isolate: false`). `tests/shadow-extractions.test.ts` (T-P6-634) replaces `scripts/lib/declared-inputs.mjs` by a copy that makes runs red. When a file before it in the worker has loaded that module, the copy takes no part, and five rows of "a check with the shadow" are red.

## Instructions
1. `tests/shadow-extractions.test.ts` empties the loaded modules before it replaces one and after its last row.
2. Look at every test file that replaces a module (`vi.mock`, `vi.doMock`). Name them, and repair those with the same fault.

## Acceptance criteria
- [ ] An order of files that was red before is green
- [ ] The handoff names every file that replaces a module

## Handoff log
