---
id: T-P6-744
title: "The verify report of the corpus has a key, so that an unchanged input is not judged again"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T22:24Z
size: S
priority: normal
depends_on: [T-P6-718]
human_gate: null
touches:
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/made-record.mjs"
  - "tests/made-record.test.ts"
  - "scripts/lib/generators.mjs"
  - "scripts/check-plan.mjs"
  - "tests/run-generators.test.ts"
  - "packages/cli/test/verify.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-744 — The verify report of the corpus has a key, so that an unchanged input is not judged again

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
A run of `ts-lean verify --gate` for the digest of the corpus is kept like the other generators (T-P6-718): the same inputs, no second run.

## Why
T-P6-718 keeps no answer of it, because the run reads the load of the machine and the state of the network. It is asked again on every layer and at every start: 204 s on four layers at the second start of round 3 (2026-12-30), about 50 s each.

## Scope
1. Name each read that takes the key away: which program, which file or connection, and what the program does with the answer. From the source and from a trace of a real run, not from the names.
2. For each: show from the source that it cannot enter the report or the digest, or take it out of the run.
3. Only a read that is named here and shown is let through, for this generator alone. The rules of the test records stay as they are for everything else.

## What applies
- **A wrong answer is a false green.** A time limit is the likely way for load to reach a verdict: a slow machine turns an answer into "timed out". Whether a report with such an answer can be kept is to be shown; if not, a run that met a limit leaves no answer.
- When in doubt the report is made again.
- A read that nobody has named still takes the key away.

## Acceptance
- [ ] The list of the reads, each with its proof or its removal, in the log
- [ ] Rows: the kept answer ends when a program of the corpus, the translator, the Lean library, Lean or the script changes; a read of the load or a connection that is not on the list still leaves no answer; a run with an answer that met a time limit leaves none
- [ ] The report made again beside the kept answer, at two different loads of the machine: the same text
- [ ] The clock on one real round, before and after. Less than half of the calculated gain: it does not land
- [ ] `pnpm check` exits 0

**2026-12-31, a091-successor-2: where the reads come from.** Traced with the tracer of the test records: `pnpm exec true` alone reads `/proc/stat` and the settings of the name resolver, and pnpm asks its registry once a day whether there is a newer pnpm. `node --experimental-strip-types packages/cli/src/main.ts --help` reads none of these. So the generator starts without pnpm. Still to show: a trace of a whole run of `verify`, and what it does at a time limit.
