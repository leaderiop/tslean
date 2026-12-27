---
id: T-P6-403
title: "A Lean program that was built from the same text is not built again: trial on ten test files, with a stop rule"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-27T12:54Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "tests/generality-proofs-step.test.ts"
  - "packages/translate/test/support/lean-probe-cache.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - "packages/cli/test/support/kept-oracle.ts"
  - "packages/cli/test/kept-oracle.test.ts"
  - "packages/cli/test/compiled-fixpoint.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
  - "packages/cli/test/drt-class-type-positions.test.ts"
  - "packages/cli/test/drt-derived-field-names.test.ts"
  - "packages/cli/test/drt-generic-type-declarations.test.ts"
  - "packages/cli/test/drt-post-state.test.ts"
  - "packages/cli/test/drt-primitive-unions.test.ts"
  - "packages/cli/test/drt-record-member-union.test.ts"
  - "packages/cli/test/effect-oracle-port-data.test.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-403 — A Lean program built from the same text is not built again

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O2, on the coordinator's order, after the measurements of T-P6-373 (`/home/yopu/.local/state/tslean-drafts/split-373/functions.md`).

## Goal
A. `tests/generality-proofs-step.test.ts` does not run the verify that check-step 89 runs.
B. Ten test files that build an oracle from emitted Lean text reuse the built program when everything it was made from is the same. A trial: it ends with a measured yes or no.

## Why
A test that builds Lean depends on the sources of the front end and the translator only through the Lean text. 263 of the 302 landings since 2026-12-01 that change `src` changed no TSIR golden, and 38 changed the Lean library.

## Read first
- `packages/translate/test/support/lean-probe-cache.ts` (T-P6-114): the store of Lean answers that exists. It holds the elaborations of `lean()` and no build. This task extends it; there is no second store and no second way to clean.
- T-P6-375 (`scripts/lib/test-reuse.mjs`): `TSL_TEST_FRESH=1` is the run in which no test takes the work of another.

## Instructions
1. A: keep the planted broken proof. One test shows that step 89 covers what the copy covered.
2. B, first the measure, then the code: the share of Lean in the processor time of the ten files.
3. The key holds the Lean text, every library module it imports, the Lean version, the options, the environment of the compiler and the files the build reads. What cannot be known gives no key, and Lean runs.
4. Only a complete, successful build is kept. A failed, killed or timed-out one leaves nothing. A damaged entry is none. `TSL_TEST_FRESH=1` turns the reuse off.
5. **Stop rule:** when the ten files do not save at least half of their Lean time over the replayed landings, the negative result is handed off and nothing more is built.

## Acceptance criteria
- [x] `npx vitest run tests/generality-proofs-step.test.ts` → exit 0, with no verify of the committed libraries in it
- [ ] `npx vitest run packages/cli/test/kept-oracle.test.ts` → exit 0, with a row each: a file edited during the build and put back, a changed setting, a new file that wins an import, an input outside the repository, a failed build, a killed one, a damaged entry, `TSL_TEST_FRESH=1`
- [x] The handoff has the processor seconds of the ten files without the store, with an empty and with a full one, and the mean and median over the replayed landings
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- No reuse may hide a failure. A verdict about the program is asked of Lean and of Node in every run; only the building of the same program is spared.
- `ts-lean verify`, the audit and the check-steps go on running Lean: a claim rests on them.

## Out of scope
- The other test files that run Lean, the test files without a key, and the shared extraction for the front end's tests: the coordinator decides after this trial.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T13:50Z · obj-O2 · claimed → review
- Did, part A (commit 3810f8f45): `tests/generality-proofs-step.test.ts` no longer runs the verify of the two committed libraries. The planted broken proof stays. Two new tests hold that check-step 89 does that work: with no arguments it verifies both libraries, with their proofs, as a gate, from the root; no profile of the check skips it, and `run-check.mjs` calls it with nothing. The file took 235 s in the records and 17 s of wall time now.
- **Did, part B: the stop rule is not met, so nothing of it is on this branch.** Over the 302 landings since 2026-12-01 that change `src`, reuse saves 43 % of the Lean time of the ten files (in the mean landing 35 %, in the median 11 %); the rule asks for half. The trial is the local branch `tsl/T-P6-403-trial`, commit a50546f72.
- Processor seconds (user and system) of the ten files, each run alone, once:

  | File | No store | of it Lean: oracle builds | other Lean | Empty store | Full store |
  |---|---|---|---|---|---|
  | `cli/compiled-fixpoint` | 92.9 | 7.8 | 65.6 | 83.9 | 103.6 |
  | `cli/drt-class-heritage` | 20.5 | 16.4 | 0.2 | 25.6 | 7.5 |
  | `cli/drt-class-type-positions` | 19.1 | 14.7 | 0.2 | 22.4 | 6.8 |
  | `cli/drt-derived-field-names` | 113.1 | 18.3 | 0.1 | 119.3 | 106.7 |
  | `cli/drt-generic-type-declarations` | 10.9 | 7.2 | 0.1 | 13.4 | 5.3 |
  | `cli/drt-post-state` | 24.6 | 19.2 | 0.2 | 32.9 | 11.1 |
  | `cli/drt-primitive-unions` | 153.2 | 10.5 | 0.1 | 176.5 | 162.7 |
  | `cli/drt-record-member-union` | 15.4 | 11.2 | 0.1 | 17.4 | 5.3 |
  | `cli/effect-oracle-port-data` | 13.7 | 7.5 | 0.1 | 15.1 | 6.0 |
  | `drt/zone-window` | 130.3 | 9.4 | 5.7 | 121.4 | 132.2 |
  | **Together** | **593.7** | **122.2** | **72.4** | **627.9** | **547.2** |

  The machine was busy and each number is one run: the large files differ by up to 20 s between runs without a cause in the store. The row of `zone-window` with a store was measured again after a fault was mended (below).
- Replay: for each landing, the files whose recorded reads (T-P6-375) it touches run; a build is spared when no module of `TsLean` changed and the front end and the translator before and after the landing give the same Lean text. That text was made for all 302 pairs, from today's fixtures.

  | | Lean time saved: total / mean / median | Whole time of the files saved: total / mean / median |
  |---|---|---|
  | 302 landings | 43 / 35 / 11 % | 16 / 13 / 8 % |
  | the last 100 | 48 / 39 / 63 % | 18 / 15 / 21 % |

  Of 1,932 runs of a file, 310 come with a changed library and 34 with a changed text: 82 % could reuse the program.
- Why it fails: `compiled-fixpoint` runs in 301 of the 302 landings, and its Lean is `ts-lean verify` and the audit, which the task keeps running. Without that file the other nine save 76 % in total, 75 % in the mean and 94 % in the median, **but that choice was made after the numbers were known, so it does not count for the rule**; and it is still 18 % of the whole time of those files.
- **The larger cost is not Lean.** 399 of the 594 s are neither. `drt-derived-field-names`, `drt-primitive-unions` and `zone-window` need 397 s, 40 s of it Lean builds. In a profile of `drt-derived-field-names` there are about 1,350 worker threads: `packages/drt/src/tsrunner.ts` starts one for each call (`isolation: "per-call"`), and with 107 s left when the program is kept, that is about 0.08 s for each. A bare worker costs 0.013 s here. The isolation is meant; the price of each start is not looked at. The other two files were not profiled.
- Acceptance:
  - `npx vitest run tests/generality-proofs-step.test.ts tests/vitest-projects.test.ts` → exit 0, 32 passed
  - `npx vitest run packages/cli/test/kept-oracle.test.ts` → exit 0, 27 passed, on the trial branch only; the four traps, a red, a killed and a damaged build, and `TSL_TEST_FRESH=1` have a row each. The box stays open, since the file is not handed in.
  - `pnpm check`: deferred to the sentinel (§9.2)
- Baseline-only: not measured (no full run).
- Probes, part A, 5 of 5 killed: no `--gate`; library B out of the table; step 89 skipped by a profile; the step called with an empty table; another project in the arguments.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry; scripts and logs in `/home/yopu/.local/state/tslean-drafts/split-373/` (`three-*.log`, `zone-*.log`, `replay-oracle.cjs`, `emit/`).
- Deviations:
  1. The first form of the trial never kept the program of `zone-window`: in a fresh workspace Lake writes notices before its version, so the key before the build was not the key after. It failed to the safe side. Mended, with a test.
  2. `touches` still names the files of part B.
- Open:
  1. `TSL_TEST_FRESH=1` does not turn off the kept Lean answers of T-P6-114, on `main` and on the branch of T-P6-375: its daily run without reuse still takes them. The trial branch has the line. The text of that module is in every key, so the 17,000 answers are made again once.
  2. If the trial is wanted later: a kept program is 31 MB, bounded at 4 GB in the store of T-P6-114, with one sweep.
- Next: the coordinator decides on the other Lean files, on the outputs of the front end, and on the cost of a worker start.

### 2026-12-27T13:58Z · obj-O2-rev-403 · review → done
- Did: independent review of part A; approved and merged, with no change to the code. Part B stays out, by the stop rule.
- **Nothing is lost.** The removed test called the same `run()` as the step, with the same libraries, arguments and `judge`; only the scratch folder and the log were its own. A full check reaches step 89 under `ci`, `deferred` and `local`, and a red step ends it.
- **Reuse.** The lookup of the full check (profile `ci`) has a green record for the committed tree. One line more in `SemverProofs.lean`, `TempoProofs.lean`, `TempoProofs/Calendar.lean` or the tsconfig of library A, and there is none: the step runs. Only an identical set of inputs is reused, for 7 days at most; GitHub CI, `TSL_CHECK_PROFILE=local` and `TSL_CHECK_FRESH=1` reuse nothing.
- Broken proofs planted in the committed libraries, through that same path, with the real Lean:
  - a false statement in A and a `sorry` in `Calendar.lean` of B → no reuse, exit 1; both libraries red, `compareNumber_refl` and `sorryAx` named
  - an axiom behind a theorem of B alone → no reuse, exit 1; A passes (27 theorems), B red, the axiom named
- Mutants of my own, 10 of 10 killed: the folder of the verify; its exit code ignored; one red library allowed; the second library left out; no `--proofs`; `run-check.mjs` calls the step with an empty table; the step skipped, two ways; `proof` out of the inputs (killed by `tests/step-record.test.ts`); UNPROVEN accepted.
- Gate, on the branch rebased onto 232b8e29b (no package in the diff, so no package suite):
  - the static steps of §9.2 rule 3 → exit 3 (its pass)
  - `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts` → exit 0, 274 passed
  - `generality-proofs-step` (with the planted proof), `step-record`, `vitest-projects`, `suite-record`, and `test-tree-purity` and `unsound-programs-open-tasks` at status `done` → exit 0, 341 passed
  - `check-plan --touches-diff T-P6-403` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Baseline-only: not measured (no full run).
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry.
- Deviations: the box of `kept-oracle.test.ts` stays open. The stop rule (instruction 5) was not met, so that file is not handed in. The numbers of part B were not measured again.
- Next: none.
