---
id: T-P6-292
title: "A worker that V8 cannot stop keeps the process of the DRT gate alive for ever"
phase: P6
lane: drt
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-28T04:16Z
size: M
priority: normal
depends_on: [T-P6-281]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/left-threads.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/index.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "docs/cli.md"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/drt/test/left-threads.test.ts"
  - "vitest.config.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/tsrunner.fixtures.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "spec/changes/CCR-EL-497.md"
kpis: []
adrs: []
evidence: []
---

# T-P6-292 — a worker that cannot be stopped

> **Filed 2026-12-26 by wf190-impl-T-P6-281**, from a probe of the neighbouring forms of T-P6-281. The defect is on `main` without that task.

## Goal
A module whose loop V8 does not interrupt is reported and the run ends.

## Why
`worker.terminate()` asks V8 to stop at its next stack check. After about four seconds of

```ts
export function json(): number { const s = JSON.stringify(Array.from({ length: 1e6 }, (_, i) => ({ i }))); for (;;) JSON.parse(s) }
```

the worker no longer stops: a plain Node 26.13 script that starts this loop in a `Worker` and calls `terminate()` after 1 s ends at 3.5 s, and one that calls it after 5 s does not end in 60 s. `process.exit` waits for the thread too. On `main` (without T-P6-281) `openTsRunner` with `timeoutMs: 5000` (the default budget of the gate) reports the timeout, `close()` returns, and the process stays alive, with one processor in use. A gate that never ends reports nothing.

The same worker answers no `cpuUsage()` request, so since T-P6-281 the call ends at the second limit (`starved`), not at its budget.

## Read first
- `packages/drt/src/tsrunner.ts`: `stop`, `givenMs`, `giveUp`
- `spec/components/009-drt-encoding.md` §8.5

## Instructions
1. Reproduce with plain Node first and find which loops are concerned (other natives that run for long, the optimized loop around them); report the V8 limit with the Node version.
2. Decide where a thread that does not stop is ended. A process of its own for the module (killed by the system, and its processor time is readable from outside) ends every form; weigh its cost per call against the worker's. Ending only the command line process is no fix for a caller of the runner.
3. A test that would hang on a regression has its own limit and kills what it started.

## Acceptance criteria
- [ ] A runner on a module of this form reports the call and the process that used it ends (a test that spawns one)
- [ ] `npx vitest run packages/drt/test/tsrunner.test.ts` → exit 0
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- How a budget is measured (T-P6-281).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T04:16Z · obj-O7-rev-421 · claimed
- Still there after T-P6-452, which watches test runs only. Seven other endless forms stop within 0.1 s; a loop over `JSON.parse` of a large text goes on after `terminate()`, also when it is asked again, and with every engine flag tried.
- Plan: no new worker before the old one has ended (at most the patience), then nothing more of this module runs; a process that exits with such a thread replaces itself by `process.execve`, which keeps its exit code. A process for each module (instruction 2) is not made: it would rebuild how the runner measures time, for a rare case.
