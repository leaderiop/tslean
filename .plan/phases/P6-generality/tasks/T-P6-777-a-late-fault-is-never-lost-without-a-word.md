---
id: T-P6-777
title: "a late fault is not lost without a word when a DRT worker is stopped"
phase: P6
lane: drt
status: done
owner: obj-O1-rev-430
claimed_at: 2026-12-31T09:15Z
size: S
priority: critical-path
depends_on: [T-P6-616]
human_gate: null
touches:
  - "docs/cli.md"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/stopped-worker.test.ts"
  - "spec/components/009-drt-encoding.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-777 — A late fault is not lost without a word when a DRT worker is stopped

> **Filed 2026-12-31T09:15Z under PROTOCOL §16** (O3) by obj-O1-rev-430, on the coordinator's order. Reviewer: obj-O1-rev-262.

## Goal
A function that throws after it has returned never counts as agreeing because the worker that would have shown the throw was stopped.

## Why
Two orders of events lose such a throw on c94913187, both reproduced without load:
1. The worker counts what is open and then asks Node whether anything holds the event loop. A callback that runs in between can start an `unref()`ed timer, which nobody counts any more.
2. The worker sends a fault and then notes "nothing open". The runner, late in reading, stops the worker at the answer before that fault, and never reads it.

The row "derives stays open for the calls after it" was red once under load: its work had ended before the next call. The report it got was right.

## Instructions
Count at the moment Node says that the loop is empty. Compare the faults sent with the faults read when a worker is stopped. No longer waits. Each row has a certain order, by signals and not by load.

## Acceptance criteria
- [x] Rows for both orders, red without the repair and green with it, in the runner and in the report of a whole run
- [x] The rows of what stays open depend on no clock
- [x] Said here: whether a function that the front end accepts can do this, alone, by its module's load code or by an external member, and what the corpus holds
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T09:46Z · obj-O1-rev-430 · in-progress → review
- Did: `packages/drt/src/tsrunner.ts`. (1) What is open is counted inside `beforeExit`, when the loop is empty, and no longer before the question. (2) The ledger has the number of faults that the worker sent, and the runner counts those it read; when they differ as a worker is stopped, that counts as open. (3) When nothing is held as a call begins, `since` is that call: an unread fault of the stopped call itself is held against no earlier function (found by the reviewer: 4 of 400 runs blamed innocent functions without it, 0 of 400 with it). Spec 009 §8.3 and §8.5.
- Can an accepted function do this? By itself no, in what I tried: the front end refuses a call of `setTimeout` or `Promise.resolve` (TSL-E407), `new MessageChannel` (E205), `AbortSignal.timeout` and a value of a `.d.ts` file (E213), a `declare function` (E243), and each function that calls such a one (E217). Beside such code yes: a function is accepted although load code of its module (E242) or a refused function stands in the same file, and it shares the worker with whatever that load code, or an import, leaves behind. So the fault that was hidden there is one of the module and not of the function.
- The corpus: a search for timers, channels, `pbkdf2`, `unref()`, `waitAsync` and `AbortSignal.timeout` finds none in `fixtures/` and in the recordings, only fixtures and helpers of our own tests.
- No repeated count with a limit, as was first proposed: when the count inside `beforeExit` is 0, nothing is left that could start anything, except what §8.5 names as not observable.
- Acceptance: on d0daed441, which is the same code before a rebase without a conflict: `stopped-worker` 85 of 85; with the runner of c94913187 four rows of the first commit are red (`passesOn` before an endless call, both rows of the unread fault, the report of a whole run), and the row of (3) is red without its line. `passesOnTwice` and the row of the load code are green on c94913187 too: they show nothing about the repair. Whole DRT report of the corpus: PASS, 229 of 229, 44,407 cases, byte for byte the committed one, so no verdict moved. static-steps passed. One at a time: tsrunner 171, tsrunner.property 1, starved-worker 11, left-threads 30, one-throw 5 (1 skipped), not-begun 17, worker-isolation 34, endless-cases 67, deep-values 33, effect 41, handed 21, clock-reads 8, compile-cache 15, module-form 11, and analyze-lean-replay of cli 38. Not run by me: `pnpm check`, and the whole suites of drt and cli, which landing place 2 runs.
- The row that was red under load ("derives stays open for the calls after it"): the report it got was right, the row was too strict. It now has four forms that no clock ends. The form `derives` stays in the row that accepts either true answer.
- Tree: code 221e4dd1812674f7448cc30ab988e99ffb51170b on 0538577df
- Baseline-only: no
- Probes: none planted; the comparison was with the runner of main, and with the first commit
- Regenerated artifacts: unchanged
- Flakes: none seen
- Evidence: this entry
- Deviations: `docs/cli.md` is in `touches` and did not have to change.
- Open: two rows read or replace private parts of the runner on purpose, since no other way made their order certain.
- Next: review of obj-O1-rev-262; lands alone at landing place 2.

### 2026-12-31T09:47Z · obj-O1-rev-262 · review → done
- **Approved:** 1f2c81053; the code is 221e4dd18. Both code commits are equal to b5ab1cc71 and d0daed441, which I read, in the range-diff.
- **Kind of change:** wide for drt and cli (PROTOCOL §9.2): the runner of every comparison with Node. **Open when I write this:** the whole suites of drt and cli on the joined head, at landing place 2. The landing merges only when they are green.
- **The fault that I found in the first version, and its repair:** an unread fault of the stopped call was held against earlier functions that had none, in 4 of 400 runs. With `since` set as a call begins and nothing is held, 0 of 400.
- **My two questions are answered in the entry above:** no verdict of the corpus moved (229 of 229 functions, 44,407 cases, the committed report byte for byte), and no accepted function was found that does this by itself. Beside load code or an import that does it, a function shares the worker with that. The fault is then one of the module, and the report says so and hides it no longer.
- **By the author, not repeated:** the rows red with the old runner, 14 test files of drt, `analyze-lean-replay` of cli, static steps on d0daed441.
