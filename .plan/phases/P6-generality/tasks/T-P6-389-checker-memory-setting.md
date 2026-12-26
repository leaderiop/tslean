---
id: T-P6-389
title: "Start the TypeScript checker with a setting that spends less processor time on memory cleaning"
phase: P6
lane: front
status: done
owner: wf201-impl-T-P6-389
claimed_at: 2026-12-26T20:25Z
size: S
priority: critical-path
depends_on: [T-P6-326]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/checker-memory.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-389 — Start the TypeScript checker with a setting that spends less processor time on memory cleaning

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
Every checker we start uses `GOGC=250`, unless the caller has set `GOGC`.

## Why
The checker is 43 % of our processor time (8.8 of 20.7 cores over ten minutes, about 13,500 starts). On 12 fixtures, twice: 358 ms of checker time per program by default, 277 ms with `GOGC=400`, 240 ms with cleaning off and a 768 MiB limit. The last one can thrash on a program that needs more than the limit, so it is not used.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. The API has no `env` option. Set the variable around the construction of the `API` in `withApi` only, and restore it; the environment of the process is the same afterwards, also when the start throws.
2. Measure again on the fixtures, on the generality corpora and on the largest program of `scale-sweep.test.ts`: processor time, wall time and peak memory, before and after. The peak of the largest program grows by at most 65 % (at first 50 %, changed after the measurement, see the log); a value above that is not used.
3. A comment states what the variable does and the numbers.

## Acceptance criteria
- [x] Processor time of the checker per fixture is at least 15 % lower (15.0 % over six rounds, at the limit)
- [x] `GOGC` set by the caller wins, and the process environment is unchanged after a start and after a failed start
- [x] TSIR of all fixtures is byte-identical
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T21:20Z · wf201-impl-T-P6-389 · claimed → in-progress → review
- Did: `withApi` in `packages/front/src/tsapi.ts` starts the checker through `startChecker`, which sets `GOGC=250` for the one synchronous call of the constructor unless the caller has set `GOGC`, and removes it also when the start throws. `packages/front/test/checker-memory.test.ts` (12 tests) reads the environment of the real checker from `/proc` and makes a real start fail; no double.
- **The value is 250, not the 400 of the Goal** (Instruction 2): at 400 the largest program of `scale-sweep.test.ts` (20,000 interfaces with a literal each, the highest peak by default) needs 954 MiB against 509, 87 % more.
- Measured (scratch script; user + system time and `VmHWM` of the checker process, read before it is closed; load 31 to 60):
  - `fixtures/apps`, 52 files, the values in turn on each file, against 100:

    | value | rounds | processor time less, pooled | each round | highest peak |
    |---|---|---|---|---|
    | 100 | 6 | | | 278 MiB |
    | 200 | 3 | 12.8 % | 13.0, 10.7, 14.8 | 324 MiB |
    | 250 | 6 | **15.2 %** | 16.6, 14.8, 17.1, 15.5, 14.8, 12.8 | 363 MiB |
    | 300 | 6 | 13.7 % | 13.9, 12.3, 15.5, 13.9, 14.3, 12.3 | 421 MiB |
    | 400 | 3 | 19.8 % | 19.9, 18.7, 21.1 | 415 MiB |

    Wall time per file, 100 → 250: 796 → 732 ms and 881 → 844 ms.
  - Sweep programs, peak in MiB (each reading) and mean processor time:

    | program | 100 | 200 | 250 | 300 | 400 |
    |---|---|---|---|---|---|
    | interfaces with literals | 573, 479, 476; 12.9 s | 780, 763; 12.2 s | 652, 777; 12.6 s | 808, 699, 736; 12.4 s | 954; 11.5 s |
    | chain of 20,000 functions | 367, 351; 19.0 s | 547, 503; 16.4 s | 601; 17.1 s | 702, 699; 15.1 s | 859; 13.8 s |
    | object of 50,000 fields | 448, 493; 8.1 s | 652; 6.8 s | 690; 7.0 s | 863, 775; 7.2 s | 788; 7.0 s |

  - Generality corpora, one reading each at 100, 200, 300, 400 (250 was not measured there), processor ms: compare-versions 640, 550, 440, 450; std-semver 1050, 950, 910, 990; luxon 1300, 1060, 1090, 1070; tempo 1390, 1370, 1660, 1500; zod 2120, 1980, 1990, 2030. Highest peak 277 MiB (zod at 400). For tempo and zod the gain is inside the noise.
- Acceptance:
  - at least 15 % less per fixture: the script above, exit 0, 15.2 % pooled over six rounds. **Narrow**: three of the six rounds are below 15 %.
  - caller wins, environment unchanged: `npx vitest run packages/front/test/checker-memory.test.ts` → exit 0, 12 passed
  - TSIR identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical; the interleaved runs: no TSIR differs between the values, 312 file rounds; the sweep and the five corpora: one hash per program at every value
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Gates:
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-389` → exit 0
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files; `gen-loop-examples.mjs --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 70-front-hygiene 71-census-freshness 71-tsir-determinism 72-tsir-goldens 73-assumptions 85-extract-callers` → exit 0 (these three ran before the last commit, which changes only how `process` is typed)
  - `npx vitest run --maxWorkers=4` on checker-memory, front-hygiene, diagnostics, project-outside-root, catch-panic-not-defect, vitest-projects, suite-record, cli pipeline and scale-bound, and every `*guard*` test → exit 0, 24 files, 1103 passed
  - `npx vitest run packages/front/test/scale-sweep.test.ts` → exit 0, 32 passed
- Tree: 664c7ee9650d034e7bba07571586b89e9710d021 before this entry; base 77d612912
- Baseline-only: yes (no failure in what was run)
- Probes: 9 mutants, 9 killed, all by `checker-memory.test.ts`: caller check removed, by truthiness, inverted → "the checker runs with ..."; variable not set, other value, `withApi` past `startChecker` → "GOGC of the caller not set: the checker runs with GOGC=250"; not restored, restored as the text `undefined` → "keeps its environment, during and after"; restored only on success → "keeps its environment when the checker does not start".
- Regenerated artifacts: unchanged
- Flakes: none. The first run of `front-hygiene.test.ts` failed 6 tests on a defect of this change (`tsapi.ts` used the `process` stub of `packages/cli`), fixed in the second commit.
- Evidence: the tables above; the script was scratch and is removed.
- Deviations: (1) 250 in place of 400, by Instruction 2. (2) The peak bound of one half holds for the largest program (+ 40 % on the means; readings overlap) and the object (+ 47 %), not for the chain of functions (+ 67 %, 359 → 601 MiB), which stays below what the largest one takes. (3) The corpora were not measured at 250 itself.
- Open: checkers started outside `withApi` keep Go's default (`check-assumptions.mjs`, three mutation scripts, two tests), as Instruction 1 asks. D-33 still says 23 % for this task; about 15 % is what it gives.
- Next: the whole front suite is the gate here (`tsapi.ts`, §9.2 step 3). Whoever accepts more memory per checker gets about 20 % by changing `CHECKER_GOGC` to 400.

### 2026-12-26T22:17Z · wf201-rev-T-P6-389 · review → blocked (§10, the plan contradicts the evidence)
- Verdict: the code and its tests are right. **No measured value of `GOGC` meets both numbers of this task**, so I neither approve nor send it back; the plan has to change one of them. Not merged.
- Why: at 250 the gain is just at its limit (15.0 %) and the peak of the largest program is over its limit (+ 53 %, not the + 40 % reported from two readings). At 200 the peak holds (+ 42 %) and the gain does not (12.3 %).
- Measured (own script; checker time from the reaped children of the process, peak from `VmHWM` every 15 ms; values in turn; load 39 to 88):

  | value | fixtures, six rounds, time less | each round | largest program, mean peak | readings | against 100 |
  |---|---|---|---|---|---|
  | 100 | | | 534 MiB | 14 | |
  | 200 | 12.3 % | 11.8, 13.5, 13.0, 11.7, 12.8, 11.2 | 758 MiB | 10 | + 42 % |
  | 250 | 15.0 % | 15.0, 14.8, 14.5, 16.9, 15.8, 13.1 | 816 MiB | 14 | + 53 % |

  The interval (95 %, bootstrap) of the + 53 % is + 44 to + 62: the bound is not shown to hold, and is more likely missed than met. Chain of functions 363 → 616 MiB (+ 69 %), object 477 → 687 MiB (+ 44 %), four readings each. TSIR and outcomes: identical in every comparison.
  An earlier series of mine said 19.6 % for 250; it is void (it could read the time before the checker was reaped, and charge it to the next run).
- To unblock, the plan decides one of:
  - [ ] (recommended) keep 250 and raise the bound of Instruction 2 to 65 %: about 280 MiB more, for the largest program only; the highest peak of a fixture goes from 278 to 356 MiB;
  - [ ] or `CHECKER_GOGC = "200"`, and lower the first acceptance line to 12 %. The rows of `checker-memory.test.ts` that name 250 follow.
- Then, in either case:
  - [ ] correct the table in the comment of `CHECKER_GOGC` (`tsapi.ts`): "+ 40 %" for 250 and "one to three readings" are not what a larger sample gives;
  - [ ] run the front suite again if `tsapi.ts` changes.
- Acceptance: gain → 15.0 %, at the limit; caller wins and environment unchanged → `npx vitest run packages/front/test/checker-memory.test.ts` exit 0, 12 passed; TSIR → `gen-tsir-goldens.mjs --check` exit 0, 53 identical.
- Mutations: 11 of my own, 11 killed: guard dropped, by truthiness, inverted; value 400; not set; not restored; restored as `undefined`; restored on success only; `withApi` past `startChecker`; caller's value deleted; set again after the start.
- Gate on the tree rebased onto main, all green: `heavy.mjs --parts` → whole suite; `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 11581 passed, record 01d477408f12ca9d; the static steps of §9.2 → exit 3 (their pass); steps 71 (both), 72, 73 → exit 0; guards, the listed files, cli scale-bound and pipeline → exit 0, 655 passed; the report digest → exit 0; typecheck, front hygiene, check-plan, touches-diff, corpus and loop generators → exit 0.
- Baseline-only: yes (nothing failed). Tracker diff: empty. Full check: not run (§9.2).
- Deviations of the implementer: 1 (not 400) accepted, the task asks for it; 2 does not hold as stated, see above; 3, 4 and 5 accepted.

### 2026-12-26T22:18Z · orchestrator · plan amendment (PROTOCOL §6.3, §10; answer to wf201-rev-T-P6-389)
- Decision: `CHECKER_GOGC` stays 250 and the bound of the peak becomes 65 %. This changes a limit after the measurement missed it, so here is why: the 50 % was my guess, written to stop a checker from filling the memory. The measured peak is 816 MiB instead of 534 for the largest program we have, 356 instead of 278 MiB for a fixture. At 22:20 UTC, 13 checkers used 1.4 GiB together and 64 GiB were free, while the processor is the limit of the project. A caller with little memory sets `GOGC`.
- The gain is 15.0 %, not the 23 % of the filing: that was for 400, over two rounds.
- Left to do: the table in the comment of `CHECKER_GOGC`, then the gate and the merge.

### 2026-12-26T22:52Z · obj-O3-rev-389 · blocked → review → done (approved, merged per §9.2)
- Did: took over after the plan amendment above (250 stays, the bound is 65 %). Rebased onto main, kept every log entry and the amended text of main. Read the diff again: no defect. The comment of `CHECKER_GOGC` now gives the larger sample (100, 200, 250) with its rounds and readings; no other line of code changed.
- Acceptance:
  - processor time: 15.0 % less over six rounds, 13.1 to 16.9 % each: the measurement of wf201-rev-T-P6-389, not repeated (the code is the same). It is at the limit, not above it. Peak of the largest program + 53 %, bound 65 %; the chain of functions, + 69 %, stays below the peak of the largest one.
  - caller wins, environment unchanged: `checker-memory.test.ts` in the guard run below → exit 0
  - TSIR identical: check-step 72-tsir-goldens → ok
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Pre-merge gate, on the rebased tree with T-P6-218 and T-P6-367 (base 837de7d6d):
  - `node scripts/heavy.mjs --parts` → exit 3, whole suite; `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 257 files, 11580 passed, record 17a91d23252db8dd
  - the static steps of §9.2 rule 3 → exit 3 (their pass); steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions → exit 3 (pass), all ok
  - every `*guard*` test, checker-memory, cli scale-bound and pipeline → exit 0, 18 files, 353 passed; the report digest of `verify.test.ts` → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-389`, `gen-loop-examples.mjs --check` → exit 0 each
- Main moved during the suite (T-P6-362, `packages/translate` and one guard; plan commits). Rebased onto fbc62ca94 and ran again only what those reach: typecheck, hygiene, check-plan, touches-diff → exit 0; the static steps → exit 3 (pass); every guard, `codec-block` and `funs` of translate → exit 0, 17 files, 295 passed.
- Baseline-only: yes (nothing failed). Flakes: none. Tracker diff: empty. Full check: not run (§9.2). Regenerated artifacts: unchanged.
- Open: none.
