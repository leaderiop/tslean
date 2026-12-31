---
id: T-P6-795
title: "The recorder of the TSIR keeps one TypeScript process for many programs"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-31T21:17Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/record-tsir.mjs"
  - "scripts/lib/kept-typescript.mjs"
  - "tests/record-tsir.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-795 — The recorder of the TSIR keeps one TypeScript process for many programs

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's yes to the measured proposal.

## Goal

`record-tsir.mjs` starts no TypeScript process for a program that can use the one before it.

## Why

`record-tsir.mjs` ran 192 times on 2026-12-31 (00:00 to 20:30) and took 60,100 s of processor time. About half of a run is TypeScript, which starts again for each of the 598 programs and reads the same libraries each time. With one process for all, 75 programs took 26 s instead of 48 s, and gave the same bytes.

## Plan

1. Each worker keeps one TypeScript process. Every program gets a new checker, and only what was parsed is shared, as in `packages/front/test/support/kept-checker.ts`.
2. A process serves programs of the same compiler options, the same resolution and the same roots. Another program gets its own.
3. A worker whose process throws or runs short of memory starts a new one and names the program.
4. The check of main (`tests/recorded-tsir-fresh-*.test.ts`) keeps one process for each program and compares.

## Acceptance

- [x] All recordings are the same byte for byte in both ways, and in reversed order
- [x] A test shows that programs with other options, another resolution or other roots do not share a process
- [x] A test shows that a worker whose process ended starts a new one and names the program
- [x] A test shows that the check of main starts one process for each program
- [x] The handoff has the highest memory of a worker, both ways

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T21:55Z · a091-successor-2 · claimed → review
- Did:
  1. `scripts/lib/kept-typescript.mjs`: a worker keeps its TypeScript process for the next program with the same key. The key is the root and every compiler option as TypeScript reads it, so also what decides the resolution. Each program gets a new checker.
  2. `scripts/record-tsir.mjs` puts the programs of one key one after the other. A program with files of its own has a root of its own and never shares (112 of 598). The other 486 fall into fewer than 50 keys.
  3. When the TypeScript process or the whole thread ends, the program is named on stderr and recorded once more in a new process. A thread that ends twice at one program is a fault of that program only; before, it ended the run without a name.
  4. `check()` keeps nothing unless it is asked to. The shares of the full check (`tests/recorded-tsir-fresh-*.test.ts`) call it as before, so main compares the two ways. The command line keeps.
- Same bytes: all 598 recordings with a kept process, with a kept process in reversed order, and with one process each. 0 differ in each of the three.
- Cost of all 598, 3 workers, loaded machine, two runs each way (user and system time):

  | | processor time | clock |
  |---|---|---|
  | kept | 378 s, 390 s | 181 s, 197 s |
  | one each | 513 s, 490 s | 234 s, 209 s |

  That is about a quarter less, not the 45 % of the sample. In the sample one process served all programs; the condition on options and roots gives 173 processes seen instead of 653.
- Memory at its highest, all 3 workers with their TypeScript processes: 3.4 to 3.9 GiB kept, 2.9 to 3.3 GiB one each. The largest single TypeScript process: 710 to 783 MiB kept, 590 to 635 MiB one each.
- `packages/front/test/support/kept-checker.ts` does the same for the tests of the front end and stays as it is. About 90 test files read it, and it also counts and follows the mutants. So the few lines that open the next program stand twice.
- Rows: at the end of `tests/record-tsir.test.ts`. They are not in a file of their own, because a new test file that starts processes has to be named in `vitest.config.ts`, on which every record depends.
- No row holds the order of the programs, or that the command line keeps: without either the answers are the same, and only the time is lost.
- Runs: all quick checks of the gate (documents, static-steps, guards, source-readers, source-rows, test-lists), `check-plan.mjs`, the 15 test files that name the recorder with the four shares of the full check, and `check-gate-readers.mjs --any`: all exit 0.
- Next: review.

### 2026-12-31T22:14Z · a091-successor-2 · review → review (one row asked for by ab8aa09ce4c03d8c2)
- Did: a row at the end of `tests/record-tsir.test.ts`, "records what the files hold now, also when they changed since the kept process read them". It fails without `invalidateAll` in `scripts/lib/kept-typescript.mjs`. `recordKept` takes the root as `record` does, so that the row needs no folder in the repository.
- Runs: that row with the line and without it; both typechecks.

### 2026-12-31T22:17Z · obj-O7-rev-421 · review → done (head bb57c7407)
- Read: the whole change over 914a0d031. The key holds the root and every compiler option as TypeScript reads it; each program gets a new checker; the shares of the full check keep no process, so main compares the two ways.
- Run on bb57c7407: `tests/record-tsir.test.ts` 22/22. Run on 1d62a0d22, from which this head differs by one row and the `home` of `recordKept`: `record-tsir.mjs --check` with the kept process, 598 recordings as they should be, and no TypeScript process left behind.
- Hand mutants: 9. Eight were killed at once; without `invalidateAll` a file that changes during a run gave an old text without a word. It has a row now, and is killed.
- From the author, not run by me: the reversed order, the costs and the memory, the 15 test files and the quick checks.
