---
id: T-P6-385
title: "The pre-merge gate names the freshness test of the recorded TSIR"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P6-363, T-P6-376]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-385 — The pre-merge gate names the freshness test of the recorded TSIR

> **Filed 2026-12-26 by wf198-impl-T-P6-363.** T-P6-363 needs these lines and could not write them: T-P6-376 held both files (PROTOCOL §6.3 (c)).

## Goal
A change of the front end that makes a recording stale is seen before its merge, not by the sentinel after it.

## Why
`tests/recorded-tsir-fresh.test.ts` runs in every full check, so a stale recording is never silent for long. But no rule of the gate before a merge names it, so a front-end task can turn `main` red.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), decision 2
- the header of `scripts/record-tsir.mjs`

## Instructions
1. PROTOCOL §9.2 rule 3: a diff that touches `packages/front`, `packages/tsir`, or the TypeScript version (`pnpm-lock.yaml`) also runs `npx vitest run tests/recorded-tsir-fresh.test.ts`; stale recordings are made again with `node scripts/record-tsir.mjs --all`, and the handoff says what changed in them. After a rebase the script runs again.
2. PROTOCOL §7, generator map: a row for `node scripts/record-tsir.mjs --check` (reads the programs of the tests, `packages/front/src`, `packages/tsir/src`, TypeScript; also run by `tests/recorded-tsir-fresh.test.ts`), and the line "what you changed" for `packages/front/src` and `packages/tsir/src`.
3. `vitest.config.ts`: put `tests/recorded-tsir-fresh.test.ts` in `LONGEST_FIRST` when it takes about a minute (54 s for 345 recordings at a load of 64; seconds with the first three).

## Acceptance criteria
- [ ] `npx vitest run tests/check-plan.test.ts` exits 0 after the edit of PROTOCOL
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T23:57Z · orchestrator · plan amendment (PROTOCOL §6.3)
- Instruction 1 is done, by a plan commit, because its absence turned `main` red (718587e1f). It also names a diff of the recordings themselves. Instructions 2 (generator map) and 3 (`vitest.config.ts`) are left; `--check` takes 58 s for 383 recordings.
