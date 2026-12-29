---
id: T-P6-617
title: "The list of the TypeScript canary names each module that we import and the candidate does not have"
phase: P6
lane: process
status: claimed
owner: obj-O3-rev-409
claimed_at: 2026-12-29T11:07Z
size: S
priority: critical-path
depends_on: [T-P6-501]
human_gate: null
touches:
  - "scripts/ts-canary-known.txt"
  - "tests/ts-canary-modules-guard.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-617 — The list of the TypeScript canary names each module that we import and the candidate does not have

> **Filed 2026-12-29T11:07Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. Owner: obj-O3-rev-409. Reviewer: ab8aa09ce4c03d8c2. Follows T-P6-501.

## Goal
The nightly shows the move to TypeScript 7.1.2 (T-P6-505) as the known failure again, and a new import of a module of TypeScript is seen here, before the night sees it.

## Why
The nightly run 52491423285 (663fb05c9) is red in `ts-canary` with "not the known failure". The list and that run differ in one line: `missing typescript/unstable/fs`. `packages/front/src/tsapi.ts` imports that module since eb6ae2923 (T-P6-545, 2026-12-28 19:54), and the list is from 13:11 of that day. In 7.1.2 no name under `typescript/unstable/` is left, so each of them that we import is missing there.

## Instructions
1. The line comes into the list, as the run printed it.
2. A row that every gate runs: the modules `typescript/unstable/*` that the files of `packages/` import, those that the canary type-checks, are exactly those that the list calls missing.

## Acceptance criteria
- [ ] Before the change of the list the row is red and names `typescript/unstable/fs`
- [ ] The row is red for a list that names a module that nothing imports any more
- [ ] The next nightly is looked at: `ts-canary` is green with its notice
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
