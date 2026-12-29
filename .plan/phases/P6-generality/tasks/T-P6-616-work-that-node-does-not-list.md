---
id: T-P6-616
title: "what a call leaves behind and Node does not list as an active resource is seen, or the module is not judged"
phase: P6
lane: evidence
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-604]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/stopped-worker.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "docs/cli.md"
kpis: []
adrs: []
evidence: []
---

# T-P6-616 — Work that Node does not list

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O2, from the review of T-P6-604; it belongs to objective O1 (no false result).

## Goal
A function never counts as agreeing while something that its calls started, and that can still throw, is out of sight of the runner.

## Why
The runner knows what a call left behind by `process.getActiveResourcesInfo()` alone. In a worker that list does not name `crypto.pbkdf2`, `crypto.subtle`, `zlib.gzip`, `Atomics.waitAsync`, `AbortSignal.timeout` and an `unref()`ed timer, and on Node 26 not always `fs.readFile` with a callback. A message of a `MessageChannel` or `BroadcastChannel` and `WebAssembly.compile` are sometimes lost when a worker is stopped. If the callback throws, the fault is lost without a word, and without the warning of a pending request. The reviewer of T-P6-604 has a program with 17 forms.
A function that the translator accepts leaves no such thing. Other code of the module can, for example one that runs while the module loads. So no false result of an accepted program is known.

## Instructions
1. Put the 17 forms into a table of rows first, each once with a settle and once with an endless call behind it.
2. Measure two ways: count what is open with `async_hooks` (the cost in instructions over the corpus, and what it does to an async recursion without end on Node 22), or say "not judged" for a module that uses what Node does not list.
3. Take the cheaper one that leaves no form of the table silent. If neither is worth its cost, say so with the numbers, and give those modules a warning.

## Acceptance criteria
- [ ] Each form of the table is a fault, leaves its functions not judged, or gives a warning; none is silent.
- [ ] The corpus writes the same bytes, and the cost is in the handoff log.
- [ ] A planted mistake for each way in which something counts as open is found by a row.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
