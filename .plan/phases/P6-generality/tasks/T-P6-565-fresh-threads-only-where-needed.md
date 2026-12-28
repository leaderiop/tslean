---
id: T-P6-565
title: "`tsl drt` starts a fresh thread for every case of every function of a module when one of them reassigns any local variable"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-28T21:16Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/writes-that-outlive-a-call.test.ts"
  - "packages/front/test/tsir-walk.test.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/worker-isolation.test.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-565 — Fresh threads only where they are needed

> **Filed 2026-12-28T20:21Z under PROTOCOL §16** (O3) by obj-O3-375, on the coordinator's order. After T-P6-564. Reviewer: a868d9042a7000864 or a23725fad9c9aea9e.

## Goal
A drt run starts a fresh thread for a case only when a value that outlives the call can change what a later case sees.

## What was found, on ffa762b3b
- `run.ts`, `isolateModules`: when one function of a module has `mutatesCaptures`, every case of every function of the module gets a fresh thread.
- The front end sets `mutatesCaptures` for **any** assignment to a local that is no parameter (`effectSummary`, `packages/front/src/lower/module.ts`), also `let out = ""; out = out + x`. `packages/translate/src/funs.ts` says so too. So the flag does not say what drt takes it for.
- In the fixture `primitive-unions` it is set by such a local. 17 functions with 120 cases each give 2,520 threads, about 47 ms each, 118 of the 131 s of `drt-primitive-unions.test.ts`.

## Instructions
1. A wrong "agree" is far worse than a slow run. Say what decides which functions can see a changed value: the one that writes it, and all that read it or call into it, through any number of calls, with the loading of the module included. Where that is not known: a fresh thread for each case, as today.
2. Rows with a planted leak from one function to another: by a variable of the module, through a call, through a closure, by the loading of the module, and through another module. Each is found.
3. What does the start of a thread load each time (47 ms)? Load less, with the same answers.
4. This also changes `tsl drt` for its users: a change record, if the rules ask for one.

## Acceptance criteria
- [ ] The rows of instruction 2, each red without its rule
- [ ] The number of threads and the time of `drt-primitive-unions.test.ts` before and after
- [ ] Reports of the corpus are the same, byte for byte, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
