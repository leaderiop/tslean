---
id: T-P6-671
title: "A TypeScript server that ends under the comparison with Node stops the generality census"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T23:40Z
size: S
priority: normal
depends_on: [T-P6-314, T-P6-632, T-P6-625]
human_gate: null
touches:
  - "scripts/tsl-census-against-node.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "tests/worker-result.test.ts"
  - "tests/census-generality.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-671 — A TypeScript server that ends under the comparison with Node stops the generality census

> **Filed 2026-12-29T23:40Z under PROTOCOL §16** (O3) by obj-O7-rev-421: landing place 2 found it where T-P6-625 meets T-P6-314.

## Goal
When the TypeScript server ends early under `scripts/tsl-census-against-node.mjs`, the census stops and writes no file, as T-P6-625 has it for `verify` and `extract`.

## Why
`compareLibrary` asks `requireEnded` only, and the script ends with 1 for every error. So the census takes `null`, writes pages that say "not compared", and then exits 1. It is red and never a false green, but the pages say something about the library where only the run failed.

## Instructions
1. `tsl-census-against-node.mjs` ends with `NO_RESULT_EXIT` on a `NoResult` of `packages/cli/src/pipeline/defects.ts`, and so when the run of another zone ended with that code.
2. `compareLibrary` asks `requireResult`.
3. A run of another zone that a signal or the memory ended says nothing about the library either.

## Acceptance criteria
- [ ] A row each: the server ends in the UTC run, and in the run of a zone; the census throws `WorkerStopped` and writes nothing
- [ ] Every other error of the script still ends with 1
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
