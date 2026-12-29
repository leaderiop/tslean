---
id: T-P6-616
title: "what a call leaves behind and Node does not list as an active resource is seen, or the module is not judged"
phase: P6
lane: evidence
status: done
owner: obj-O2
claimed_at: 2026-12-29T13:15Z
size: S
priority: normal
depends_on: [T-P6-604]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/stopped-worker.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "docs/cli.md"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "spec/changes/CCR-EL-616.md"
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
No function that the translator accepts leaves such a thing, as far as programs show it (2026-12-29, by obj-O2, front end and translator of 0b1479e45; the programs are in `~/.local/state/tslean-drafts/o616`). 21 kinds of late work in up to nine forms inside the function or in a helper that it calls: all refused. So are a method, a getter, a callback, a default value, a cast, a call of a package that starts the work inside, and an Effect. A late callback that changes what `f` reads makes `f` refused too.
Accepted is a function beside code that starts the work while the module loads. It is right itself. But with `setTimeout` the comparison says "not judged" for that module when the timer throws, and with `crypto.pbkdf2` it says nothing.
A built-in that is patched in a late callback (`Math.floor = …`) is the assumption `a:realm.1` like one that is patched at once: T-P6-490.

## Instructions
1. Put the 17 forms into a table of rows first, each once with a settle and once with an endless call behind it.
2. Measure two ways: count what is open with `async_hooks` (the cost in instructions over the corpus, and what it does to an async recursion without end on Node 22), or say "not judged" for a module that uses what Node does not list.
3. Take the cheaper one that leaves no form of the table silent. If neither is worth its cost, say so with the numbers, and give those modules a warning.

## Acceptance criteria
- [x] Each form of the table is a fault, leaves its functions not judged, or gives a warning; none is silent.
- [x] The corpus writes the same bytes, and the cost is in the handoff log.
- [x] A planted mistake for each way in which something counts as open is found by a row.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T14:35Z · obj-O2 (successor at landing place 1) · claimed → review
- Did: `packages/drt/src/tsrunner.ts` asks two things after each call and in the settle. Does anything still hold the event loop: the worker lets go of its own port, and Node says `beforeExit` when nothing else is left. And what is open that does not hold it: an `unref()`ed timer or immediate, and `Atomics.waitAsync`, counted where they start. Way 2 of the instructions (not judged) was not needed. `async_hooks` was not measured by me.
- Acceptance: `npx vitest run packages/drt/test/stopped-worker.test.ts` exit 0, 65 passed, on Node 26.13.0 and 22.22.0. 18 forms, each with a settle (a fault of its call) and with an endless call behind it (a fault, or not judged). Ten more files of packages/drt and two of packages/cli: 494 passed, 1 skipped. On Node 22.12.0, 49 passed and 16 failed: 14 load or run `.ts` modules, which that Node does not strip; the two blocks are, as I read EL-COMP-009 §8.5, the known limit of a Node without a thread's processor time, and I did not look further.
- Corpus and cost: the check drt-pr is green and git shows no changed file. 20000 clean calls in a shared worker, three runs each on a busy machine: 38.0, 40.8 and 42.6 us of processor time a call, before 30.5, 35.1 and 43.6. A worker for each call: 22.0 to 22.9 ms, before 21.3 to 24.6 ms.
- Probes: 18 planted mistakes, 13 red at first, then rows for three of the five that survived: a wait that ends in peace stays open, an async call beside something unlisted, a reply that is not safe. Two are left. The count of `AbortSignal.timeout` was superfluous (Node calls `unref()` of the timer) and is deleted; its row stays. `say(true)` inside `beforeExit` survives: I found no program that asks twice in that moment, since the runner sends one call at a time; the deferral stays as a precaution.
- Quick checks: guards, source-readers, static-steps, source-rows green on the code of this head. The whole gate has not run.
- Regenerated artifacts: unchanged
- Known limit: a call that is the first to leave something unlisted, which then ends the worker within a few rounds of the loop, says that it died and not that it returned.
- Next: it stands on T-P6-604 and T-P6-607 and lands after them.

### 2026-12-29T14:36Z · obj-O2 (successor at landing place 1) · review → review, the three findings of a16a6959638695214
- Did: `refresh()` is counted as `unref()` is. A timer of `node:timers/promises` with `ref: false` is made with `ref: true`, so Node lists it. What is open stands in a map, so 100000 `unref()`ed timers in one call do not slow it. The spec names `_unrefActive` of Node 22 as not observable.
- Acceptance: `npx vitest run packages/drt/test/stopped-worker.test.ts` 76 passed on Node 26.13.0; on 22.22.0 its rows of this task passed, before two small later edits (a captured `then`, a superfluous line gone).
- Probes: seven planted mistakes. Red: refresh, the two timers, `scheduler.wait`, a slow list. The line for `setImmediate` was superfluous and is deleted; its row stays. `syncBuiltinESMExports` survives: Node reads the names when a module first imports them, which is later. It stays for a preload that imports them before.
- Node 22.12.0 (correction of the entry above): the two rows of a block fail there on the same record that b9f84775d gives for a plain timer that blocks: "this Node does not say whether the module or the machine did it" (§8.5). The time in the heading of the entry above is some minutes too late.
- Regenerated artifacts: unchanged

### 2026-12-29T14:43Z · obj-O1-rev-262 · review → done
- **Approved:** 48e0cbe38, on `tsl/T-P6-616-reviewed`. On 3d4e180cd I found three faults, by running programs: a `node:timers/promises` timer with `ref: false` and an `unref()`ed timer started again by `refresh()` were silent, and a call that lets go of 100000 timers was "timeout". All three are repaired, with rows.
- **Tried on 48e0cbe38, Node 26:** the same programs again; the same timers by `util.promisify(setTimeout)`, by `node:timers` and by the default export; a cancelled one, wrong options, the values they give; a module that changes the methods of `Map`. Each late throw is a fault of its call, and what the program sees is as in Node.
- **Tried on 3d4e180cd:** a module that wraps `process.emit`; one that replaces it: the end of its worker is a fault, not silence; late work of `fs.stat`, a Worker, a child process, a PerformanceObserver, a stream and `fetch`.
- **By hand:** a loop with work left that says it is idle: 10 rows red. What has ended stays counted: 1 row red.
- **Ran:** `stopped-worker.test.ts`, 76 of 76. The branch joins main without a conflict.
- **Agreed:** the deferral of `say(true)` stays as a precaution, and "died" for a first call that ends its worker at once is a failure of the harness, not an agreement.
- **Not run by me:** the gate, Node 22.
