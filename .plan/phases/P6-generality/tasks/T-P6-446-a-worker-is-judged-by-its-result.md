---
id: T-P6-446
title: "The census reads a line of the TypeScript server as a failed module, and a worker that was killed as a property of the module"
phase: P6
lane: process
status: done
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
- [x] Rows: a good run with the line; a killed worker; a killed server; a time-out; exit 0 without a result; a real extraction failure
- [x] Each row fails without its part of the repair
- [x] No recorded census changes
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T22:56Z · obj-O1-rev-430 · handoff
- **One judge**, `scripts/lib/worker-result.mjs`: exit code 0 and a whole result (its module, `hasModule`, its outcomes) is good, whatever stderr holds. Another exit code is `extraction-failed`, and the log has the code, the signal and the whole stderr. A signal, `128 + n`, the time limit, a full buffer, a program that does not start, or exit code 0 without a whole result stops the run with exit 1, the module and the cause, and no file.
- **The server too**: with the TypeScript server killed (`kill -9`, 20 runs at different moments, two programs) the worker ended with exit code 1, which reads as a failed extraction. The worker now waits for its server to end and ends as it did, `128 + n`. Limit: SIGTERM from outside is not told apart, since the front end ends the server with it; and a server that Go itself ends (heap full, panic) exits with code 2 and no signal, so its module is `extraction-failed` and the log says why.
- **Users**: `tsl-census.mjs` (the census and the timing), `bench-front.mjs`, `tsl-census-generality.mjs` (`extract`, `verify`, `tsc`), `tsl-census-e2e.mjs` (a killed CLI was "exit 1", some refused), `check-determinism.mjs`. The keys of steps 14, 71 and 88 and the rules of the gate hold the new file. Left alone: the check steps, which pass an exit code on; `g3-pack` and `dpg1-pack`, which stop when the output does not parse; `diagnosticOf`, which compares two texts of stderr.
- **How often the line comes**: old worker, 240 runs, 12 at a time, one small program: 1 with the line, all 240 with exit code 0 and a result. Three old and three new censuses, two at a time, load 35 to 67: 438 workers, none with the line, none with another exit code, all six files byte-identical to the committed one. With 1 in 200 to 240, a replay of 73 loses a module in 26 to 31 of 100 runs and two in a row in 7 to 9 of 100. So the two losses of the joint gate (`EvaluationId.ts`, `Matcher.ts`) need no second cause, but its log does not prove which it was: it shows only that no line began with `Error: ` or held `panic:`. The next one says it.
- **Tests**: `tests/worker-result.test.ts`, 10 tests, the real census script over a stand-in front end; 16 mutants by hand, all killed. Check-step 71 prints the whole log of a lost module (found by the reviewer). With `tsl-census-readonly`, `tsl-census-e2e`, `vitest-projects`, `step-record`, `qadi-snapshot`: 6 files, 181 passed; the tests of the gate: 2 files, 61 passed.
- **Steps** on this head: 71 (the census is fresh), 14 and `check-determinism.mjs --tsir` passed.
- **Not run**: step 88 (the generality census), step 78, `bench-front.mjs`, the `--translate` census. `pnpm check` is deferred (§9.2).

### 2026-12-27T22:58Z · obj-O6-rev-382 · review → done
- **Verdict**: approved on e2681a22a. One finding on 3a00e9890, repaired there: check-step 71 kept only the first line of the log of a failed worker, so the stderr that says why was lost again.
- **The cause, measured**: the worker of main, 200 runs, 8 at a time, load about 60: all exit code 0 with a whole result, 1 with `context canceled`. Its result equals a second run. 40 runs of the front end alone: the one that printed the line was also the one whose server ended with exit code 1, after good work. So neither stderr nor the exit code of the server may decide.
- **The server ended from outside**, at different moments, on 3a00e9890: SIGKILL, 30 runs → exit code 137 each time. SIGQUIT and SIGABRT, 190 runs → exit code 1 or 131 where the signal hit, never exit code 0 with a wrong result.
- **`hasModule`** is true for ten odd modules: empty, only a comment, only types, only `export *`, everything refused, only an import, a script, a type error, a syntax error, a path with a space and an accent.
- **Mutants**: 7 on 3a00e9890, all killed (SIGTERM counted; no wait for the server; nothing keeps the worker alive; the server not watched; 128 + n as a plain failure; a stop that exits 0; the result of another module). 1 on e2681a22a: the filter of step 71 without the indented lines → 1 of 10 fails.
- **Not run in the review**: steps 14, 71 and 88; the gate of the train runs them.

### 2026-12-28T00:20Z · a091-successor · a hang in the joint gate, repaired
- **Hung in the joint gate** (script tests, at e335574f8): the tracer of the test records waits for every process that a test file started, and in the cases `killed` and `empty` of `tests/worker-result.test.ts` the stand-in for the TypeScript server outlived its worker. The coordinator found it and stopped the processes left over.
- **Now** the stand-in ends when its input closes, as the real server does. After each case the file asks that none is alive, and stops one that is, so a red row does not hang either. Red before in exactly those two cases, green after: 10 passed.
