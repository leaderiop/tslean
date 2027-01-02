---
id: T-P6-896
title: "The judgement of module state reads once what the source alone shows"
phase: P6
lane: front
status: blocked
owner: obj-O6
claimed_at: 2027-01-02T15:30Z
size: L
priority: normal
depends_on: [T-P6-883, T-P6-863]
human_gate: null
touches:
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/loads-the-project.ts"
  - "packages/front/test/kept-imports.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-896 — The judgement of module state reads once what the source alone shows

> **Filed 2027-01-02 under PROTOCOL §16** (O6) by obj-O6, by decision of the coordinator, from the profile after T-P6-883.

## Goal
An extraction reads once what does not depend on the outcomes, and every judgement stays the same.

## Why
One profile per program at e8a68e773, on a loaded machine, in parts of the processor time of our Node process. The steps overlap.

| Step | fixtures/apps | qadi core | five lines with Effect |
|---|---|---|---|
| The judgement (`judgeState`) | 13.1 %, 7 analyses | 40.6 %, 9 analyses | 26.4 %, 4 analyses |
| The imports of all files (`importsOfAll`) | 3.2 %, 11 times | 7.0 %, 13 times | 10.0 %, 8 times |
| The search for made texts (`TextMakers`) | not seen | 6.1 %, 8 times | not seen |

`namesUsed` and `hasFileThis` of load-order.ts open each node 11 to 14 times in fixtures/apps and 13 times in qadi core.

## Instructions
1. **Slice A:** the imports of all files are read once per program. `namesUsed` and `hasFileThis` belong to it if one walk can answer them.
2. **Before slice B:** a list, for each summary, of everything that it reads: `present`, what an analysis does not believe, the outcomes, the options. Then a count of how much can be shared, sent to the coordinator before anything of B is built.
3. **Slice B:** what that list allows. Shared is only what the source alone decides. What is in doubt is part of the key, or is not shared.

## What it waits for
- T-P6-883: the memory of answers, on which this is measured.
- T-P6-863 holds load-order.ts and adds lines to it (PROTOCOL §6 rule (c)). Slice A begins when it has landed.
- Slice B needs module-init.ts, which T-P6-888 and T-P6-891 hold. The file and these two tasks are added here when B begins.

## Acceptance criteria
- [ ] Each slice: every kept answer compared with a fresh one over all fixtures, qadi core and tempo, and none differs
- [ ] Nothing that came from a panic of the checker is kept, and nothing reaches another program; a row for each
- [ ] Recordings, goldens and outcomes unchanged
- [ ] `work-count.test.ts` within its limits, which stay; the peak memory of qadi core before and after
- [ ] Processor seconds at a quiet moment, or counted instructions, before and after each slice
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The second program of the packages (T-P6-884), and the reads of the panic sweep (T-P6-886).
- The types of other modules (`knowOtherModules`): after this task, unless it makes them smaller anyway.
- The time to load our own modules: measured apart; it gets a task only if its numbers justify one.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
