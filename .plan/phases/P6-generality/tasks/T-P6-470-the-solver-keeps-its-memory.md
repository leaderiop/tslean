---
id: T-P6-470
title: "`analyze` takes 8 GB for 100 small functions: the memory of a retired solver is never given back"
phase: P6
lane: smt
status: done
owner: obj-O7
claimed_at: 2026-12-28T05:12Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/smt/src/check.ts"
  - "packages/smt/test/check-isolation.test.ts"
  - "packages/smt/test/solver-memory.test.ts"
  - "packages/smt/src/z3-instance.ts"
  - "vitest.config.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
---

# T-P6-470 — The memory of `analyze` does not grow with the program

> **Filed 2026-12-28T05:12Z under PROTOCOL §16** by obj-O7, a slice of O7. Found while the memory of T-P6-463 was measured.

## Goal
The memory of `analyze` has a bound that does not depend on how many functions the program has.

## Why
Measured on the code of `main` (86f2a4f0d with T-P6-459, which does not touch the solver):

| What | Memory |
| --- | --- |
| `analyze` on 100 functions `(a, b) => a > b + i ? a - b : 1` with one `ensures` | 8.2 GB, 46 s |
| the suite of `packages/smt` with one worker | 7.7 GB |
| `check-isolation.test.ts` alone | 4.2 GB |

84 equal checks through `runCheck` in one process grow by about 12 MB each, also with a forced garbage collection after each one, and do not fall at the 48th, where the instance is retired (T-PS-14). The heap of JavaScript stays near 100 MB. So retiring an instance does not free it. What still holds it is not known.

## Read first
- `packages/smt/src/check.ts`; `kill-threads.js` and `high-level/high-level.js` of `z3-solver`

## Instructions
1. Find what holds a retired instance.
2. Release it, or give the solver a process of its own that ends with it. The isolation of the checks (T-PS-14) and the answers stay.
3. State the time per check before and after.

## Acceptance criteria
- [x] A row, red before: many checks in one process stay under a stated bound
- [x] `analyze` on 100 and on 300 small functions: the same memory, within a stated margin
- [x] The answers on the corpus and on the bench are unchanged
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T05:37Z · obj-O7 · claimed → review, head 8b4ab921d
Branch `tsl/T-P6-470-solver-memory`, from main 2f9d1ece2.

**Cause: many instances side by side, and every one full of old contexts.** The JavaScript heap was never the matter (about 100 MB). Shown with weak references and the path in a heap snapshot:
1. An instance that was ended stayed for ever, also one that never checked anything. `killThreads` of z3-solver ends the threads only. The runtime around the program waits for messages with `Atomics.waitAsync(…).then(checkMailbox)`; nobody ends that wait, and through it the engine holds the instance with its memory.
2. Inside an instance the high-level API never deletes a context: about 8 MB for a small script.

**Repair, without a process of its own:**
1. `z3-instance.ts` ends an instance: it says that no thread lives (`_emscripten_thread_init(0, …)`) and wakes the wait once, which then does not wait again. For that it instantiates the program itself; the program is compiled once per process.
2. `check.ts` makes the calls of the high-level API itself, in the same order, and deletes the context after each check. Under the high-level API it cannot be deleted: the finalizers of its objects use it later.

| | before | after |
| --- | --- | --- |
| 288 checks in a row | 2,674 MB, 21 ms each | 203 MB, 9 ms each |
| `analyze`, 100 small functions | 8.2 GB, 46 s | 341 MB, 59 s |
| `analyze`, 300 small functions | not finished in 85 s | 359 MB, 183 s |
| median of the bench | 192 ms | 124 ms |

The machine had a load of 45 to 75, so the times are rough; the two of `analyze` were taken at different loads.

**No answer changed.** 3,074 different scripts, all that the suite of `smt`, the bench, the corpus, `analyze.test`, `report.test` and the projects of 100 and 300 functions send: status, text of the model and text of the error are the same (2,328 sat, 584 unsat, 7 unknown, 155 refused). For them the old code took 27.2 GB, the new one 286 MB. The reports of the bench are equal but for times.

**Tests.** `solver-memory.test.ts`, each row in a process of its own: 300 checks under 600 MB, 150 refused scripts under 600 MB, five ended instances all let go of. Mutants: no `del_context`, no `thread_init`, no `notify`; all killed. `packages/smt` 365 passed; `analyze`, `report` 44 and `check-isolation` 13 passed; quick checks of the gate without `plan-state` green.
- `report.test` failed once in its `verify` step, in this new worktree before its Lean runtime was built, and passed after.
- `check-isolation` failed once: a limit of 1 ms was lost and the check ran to its answer. That is not new: 4 of 500 with the old code, 0 of 500 with the new one. `analyze` uses 5,000 ms. The rows have 20 ms now.

**For the next version of z3-solver:** the two exports and the wait are parts of Emscripten's runtime. If they change, the third row is red.
Not run: whole suites of the other packages, `compare-outputs` (no Lean text is touched).

### 2026-12-28T05:55Z · obj-O1-rev-262 · review
- Result: approved at 8b4ab921d, except for my repair e368900ee on `tsl/T-P6-470-review`, which somebody else reads. Status stays `review` until then.
- Repaired, row first and seen red (it is green with the old code): when Z3 ends its own program (`exit(101)`, out of memory), the cleanup after it aborted the instance. The error lost its cause, and no later check of that instance got an answer. Now nothing is given back then, and the next check gets a fresh instance. Also: a failed compilation of the program is not kept.
- Checked: 3,700 mixed checks, up to 12 at once, with time limits, `rlimit`, refusals and models of known values, none wrong; the first 2,700 were nearly all of one kind. An instance ended under a running check: no answer ever comes, and a check beside it is right. `runCheck` ends none that has a check.
- `check-isolation`: 6 of its 13 rows are red without the reset of the parameters, those with 20 ms among them.
- Time and memory, one after the other, three times, load 60 to 110: 100 functions 69, 65, 82 s and 8.2 GB before; 60, 63, 94 s and 342 MB after. Processor time 54 to 55 s before, 49 to 54 s after. The two reports are the same bytes. Suite of `smt` with 2 workers: 42 s, 7.8 GB before; 39 and 30 s, 0.8 GB after; 369 green.
- Not new, and open: a check that really fills the 2 GiB of the program ends the whole process of `analyze`, before and after this change.

### 2026-12-28T06:07Z · obj-O1-rev-262 · review → done
- Did: the author (agent ae1bee9ebdd48c5d7) has read my repair e368900ee and approves it. The branch is put on main 571f36f7f, the three commits unchanged (`git range-diff`): code head 3088b21d4.
- Acceptance, by the reviewer:
  - Rows, red before: `solver-memory`, 300 checks and 150 refused scripts under 600 MB each; both red with the old `check.ts`.
  - The same memory: `analyze` on 100 functions 342 to 344 MB, on 300 functions 357 MB (154 s).
  - Answers: each script that the suite of `smt` and `analyze`, `analyze-type-valid`, `analyze-bigint`, `report` and `report-wide` send, given to the old and the new code: 579 checks, 304 different scripts. 578 have the same status, model and error text. One differs, with a limit of 1 ms: `unsat` new, `unknown` old; at such a limit it depends on the time. In that run, where every check ran twice, two rows failed (`analyze.test` at its time limit of 30 s, `report.test` in its first command). On the code as it is, both files are green. The 3,074 scripts of the entry above are the author's count.
  - `pnpm check`: deferred to the sentinel (§9.2).
- Tests on 3088b21d4: `analyze`, `report`, `solver-memory`, `check-isolation` → 113 passed. The suite of `smt` was green (369) on e368900ee, before the branch was put on main.
- Baseline-only: no
- Regenerated artifacts: none
- Open, for a task of its own (the author files it): checks that wait in the queue of an instance whose program has ended are still answered by it, as before this change; they should move to a fresh instance. A row for the retry after a failed compilation. A check that really fills the 2 GiB ends the whole process.
