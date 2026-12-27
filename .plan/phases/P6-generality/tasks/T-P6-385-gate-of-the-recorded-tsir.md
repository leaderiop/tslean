---
id: T-P6-385
title: "The gate before a merge is one command"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-27T12:00Z
size: M
priority: critical-path
depends_on: [T-P6-363, T-P6-376]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - ".tasks/README.md"
  - "vitest.config.ts"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-plan.mjs"
  - "tests/gate.test.ts"
  - "tests/check-plan.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-385 — The gate before a merge is one command

> **Filed 2026-12-26 by wf198-impl-T-P6-363.** T-P6-363 needs these lines and could not write them: T-P6-376 held both files (PROTOCOL §6.3 (c)).

## Goal
`node scripts/gate.mjs` picks and runs the checks a merge waits for, and `node scripts/gate.mjs --merge` merges only what they judged. A change that would turn `main` red by a known rule is seen before its merge, not by the sentinel after it.

## Why
`tests/recorded-tsir-fresh.test.ts` runs in every full check, so a stale recording is never silent for long. But no rule of the gate before a merge names it, so a front-end task can turn `main` red.

That was one rule of many: PROTOCOL §9.2 rule 3 has grown to a page of prose that each reviewer turns into commands by hand. `main` was red after rules nobody had listed, and T-P6-360 was merged after `main` had moved, without the reruns ([OBJECTIVES.md](../../../OBJECTIVES.md), O3, Found on the way).

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), decision 2
- the header of `scripts/record-tsir.mjs`

## Instructions
1. PROTOCOL §9.2 rule 3: a diff that touches `packages/front`, `packages/tsir`, or the TypeScript version (`pnpm-lock.yaml`) also runs `npx vitest run tests/recorded-tsir-fresh.test.ts`; stale recordings are made again with `node scripts/record-tsir.mjs --all`, and the handoff says what changed in them. After a rebase the script runs again.
2. PROTOCOL §7, generator map: a row for `node scripts/record-tsir.mjs --check` (reads the programs of the tests, `packages/front/src`, `packages/tsir/src`, TypeScript; also run by `tests/recorded-tsir-fresh.test.ts`), and the line "what you changed" for `packages/front/src` and `packages/tsir/src`.
3. `vitest.config.ts`: put `tests/recorded-tsir-fresh.test.ts` in `LONGEST_FIRST` when it takes about a minute (54 s for 345 recordings at a load of 64; seconds with the first three).
4. `scripts/lib/gate-rules.mjs`: one table, a row per check: which changed paths ask for it, which can change its result, its command, its reason. A path that no row knows asks for every check. The guards and the tests that read the source of every package run always.
5. `scripts/gate.mjs`: reads the diff to `main`, runs the cheap checks first and stops at a red one, then the others side by side through the queue of `scripts/heavy.mjs`. It keeps the tree and the result of each check; a second call runs only the checks whose result the changes since then can affect.
6. `scripts/gate.mjs --merge`: the merge and both trackers under the §5 lock. It refuses when `main` has gained anything but `.plan/` and `.tasks/` changes, when a check is missing, red or older than a change it reads, and when the status of the task is not `done`.
7. The table is tested against the merges since 2026-12-24 and the red checks of the sentinel. PROTOCOL §9.2 rule 3 becomes a few sentences that name the command.

## Acceptance criteria
- [x] `npx vitest run tests/gate.test.ts` exits 0; it holds one row per red check of the sentinel since 2026-12-24 that a rule can catch, and one per refusal of `--merge`
- [x] `npx vitest run tests/check-plan.test.ts` exits 0 after the edit of PROTOCOL
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Any change of what is accepted, refused, emitted or reported.
- Which test files of a suite run (T-P6-375), `scripts/run-check.mjs`, `scripts/heavy.mjs` and the sentinel: the gate calls them.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T23:57Z · orchestrator · plan amendment (PROTOCOL §6.3)
- Instruction 1 is done, by a plan commit, because its absence turned `main` red (718587e1f). It also names a diff of the recordings themselves. Instructions 2 (generator map) and 3 (`vitest.config.ts`) are left; `--check` takes 58 s for 383 recordings.

### 2026-12-27T12:00Z · obj-O3 · plan amendment (PROTOCOL §6.3), claimed
- Widened from naming one check to the whole gate as one command (slice of O3, asked for by the orchestrator): instructions 4 to 7, the touches `scripts/gate.mjs`, `scripts/lib/gate-rules.mjs` and `tests/gate.test.ts`, size M. Instructions 2 and 3 stay.

### 2026-12-27T11:28Z · obj-O3 · claimed → review
- Did: `scripts/lib/gate-rules.mjs`, the table (a row per check: what asks for it, what makes its result old, command, reason); `scripts/gate.mjs`, its runner, `--list`, `--merge`, `--wait`; `tests/gate.test.ts`; PROTOCOL §9.2 rule 3 (a page became one rule that names the command) and §7 (generator map: recorded TSIR); `vitest.config.ts`: a row in `SPAWNING_TESTS`, and `tests/recorded-tsir-fresh.test.ts` in `LONGEST_FIRST` (265 s in the green check of 82ab9818e).
- Acceptance, code at 2a3ba3201:
  - `npx vitest run tests/gate.test.ts` → exit 0, 50 passed
  - `npx vitest run tests/check-plan.test.ts` → exit 0, 255 passed, before and after the edit of PROTOCOL
  - `node scripts/gate.mjs` on this branch → its six quick checks green in 26 s (static steps, guards, source readers, documents, plan state); I ended it when `lean-build` began. The rest (`lean-build`, `root-tests`) is the reviewer's. The commands of the other rows were not run through the gate for real: their steps and test files are checked to exist, and the first command of `spec-readers` was run by hand (exit 0).
  - `pnpm check` → not run, deferred to the sentinel (§9.2)
- Red checks of the sentinel since 2026-12-24: 19. Six were load or time limits, no rule. Twelve had a cause in the code, and on the real paths of the merge that brought it the table picks the check that fails: nine quick checks, and one each by `digest`, `cli-pins`, `recorded-tsir`. Most of these rules were written after their red, so this proves the table complete for the past, not for the next one. The thirteenth, db14dcb31, was an import cycle that failed in some load orders only: the suite is picked and could have been green.
- Cost over the 184 merges since then, by the rough seconds of the table (wall time on a busy machine, not measured processor time): 64 h, median 20 min a merge. What the handoffs name, priced the same way, is about 37 h. The quick checks are 3.3 h of the 64 and catch nine of the twelve. The suites are 33 h. `generality-census` and `generality-proofs` are 9 h, were named in 86 and 42 handoffs, and caught nothing.
- Narrowed on purpose: steps 80, 81 and 90 declare the source of the front end and the translator as inputs, but see it only through the committed corpus, which steps 72 and 74 compare with that source. They run when a committed file, `lean/`, or the source of cli, drt or smt changes. This saves 11 h of the 184 merges.
- Widened: a change of `packages/tsir/src` runs the suites of front and translate too, and one of `lean/TsLean` that of translate; a change of a script runs all of `tests/`; a change of `spec/` runs the tests that hold it against the code; three more source readers that no rule named (`adapter-effect`, `ownership-integration`, `t-p5-08-adapter-boundary`).
- Probes: 41 hand-made mutants by `scripts/hand-mutants.mjs`, all killed at the end; four had survived first (a plan commit that lands during the wait for the lock, three on the patterns) and got rows.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open:
  1. `main` gained code twice during my own runs. A gate that waits long is refused then, and repeats what the new files can affect; for the suite of translate that is nearly every merge. T-P6-375 makes that cheap (only the test files that read the change), and the gate uses it as soon as it is merged, because it calls `heavy.mjs --kind suite`.
  2. The lists `reads` of the suites come from the records of T-P6-374 of today; a new kind of input needs a new entry. The table says so.
- Next: review with `node scripts/gate.mjs --list`, then the command itself.

### 2026-12-27T15:15Z · obj-O3 · review → review (second round, asked for by the orchestrator)
- Did: the table narrowed, then made simpler after the merge of T-P6-375. The gate writes down the processor time of each check.
  - Steps 88 and 89 run only for a change of the foreign projects, their census and its scripts, or the proofs. The reason of each row says that the sentinel runs them on every check before a push. The reasons of 80, 81 and 90 hold the argument about the committed corpus.
  - A changed script runs the tests that name it, or something that uses it (`testsNaming`), not all of `tests/`.
  - Suites run whole and keep no list of what they read: any change of code starts one again, and T-P6-375 reuses its unchanged test files.
  - A gate has three checks at a time in the queue, and those that need no place there do not wait behind them.
- **It saves no processor time.** Over the 184 merges since 2026-12-24, at the prices measured below, one pass of the gate costs 115 h with the reuse of T-P6-375 (130 h without; the first version 160 h). The suites alone, over the 161 merges with a recorded suite run and each suite once per merge: 69 h as people ran them, 74 h as the table picks them. Other checks: 38 h in the gate; those I recognise in the handoffs come to 20 h, a lower bound, because single test files that people ran are not counted. People also repeated suites (117 h of green runs against 82 h, without reuse); what the reuse now saves of that is not measured. The shares are an estimate from the records of what each test file reads.
- What it gives: one command, a choice that forgets no known rule, a merge that is refused when `main` moved or a check is missing. A test file without its line in `SPAWNING_TESTS` is found by `vitest-projects`, which runs on every change.
- By row (picked, processor hours with the reuse): front suite 78, 43.1; translate suite 141, 26.2; recorded-tsir 83, 7.4; cli suite 17, 6.6; script-tests 56, 4.7; cli-pins 139, 3.5; outcomes 75, 3.2; every other row below 2.5.
- Reds: the table still picks the failing check for all twelve that had a cause in the code. Nine are caught by the quick checks, which take about 100 s of processor time.
- Measured (processor seconds; wall seconds without the queue): front suite 2154/672, cli suite 1785/418, translate suite 899/243, library after a Lean change 721/531, drt suite 514/179, recorded-tsir 319/80, drt-mutation 313/168, features 287/359, lean-scenarios 241/74, step 89 238/118, step 88 230/103, outcomes 154/175, report-claims 136/141, cli-pins 90/58, digest 63/54, drt-pr 62/79, lean-build 59/55 (53 when nothing changed). All before the reuse, on a busy machine.
- Acceptance, code at b14808ae3:
  - `node scripts/gate.mjs` on this branch → GREEN, 8 checks, 292 s of processor time. `tests/gate.test.ts` (53 tests) ran whole in it.
  - `npx vitest run tests/check-plan.test.ts` and three more files → exit 0, 320 passed, before the rebase onto T-P6-375
  - `pnpm check` → not run, deferred to the sentinel (§9.2)
- Every slow row ran for real, on two throwaway commits. Red in the first trial: `script-tests` (two faults, below), and the suite of tsir by my own comment in a generated file. `foreign-extracts` was started by hand with the command of its row; `support-readers` never ran, its command is only checked to name the right files. The trials ran before the rebase onto T-P6-375, so the gate has not yet started a suite with the reuse.
- Found by the trials: `run-check.mjs --vitest-only` is never green without the files of the known failures, so a chosen list of tests was always red; and three waiting suites kept the checks idle that need no place.
- Found by holding the table against the records of T-P6-375: tests that read `Tests/Value.lean`, support files of other packages, the foreign projects, or every file of the repository. They have rows now.
- Probes: 26 more mutants; four survived first and got rows; all killed at the end.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open:
  1. Known gap: about 70 test files outside the package read the source of front, 78 that of translate, 128 that of tsir (mostly cli and drt). The gate runs `cli-pins`, and `digest` for tsir, in their place, as in the first round; the sentinel runs all. To run them costs up to 4,600 s of test time a merge.
  2. The local branch `trial/T-P6-385-every-row` holds a throwaway commit. It is not merged, so `git branch -d` refuses it, and I did not force it.
- Next: review with `node scripts/gate.mjs --list`, then the command itself.

### 2026-12-27T17:00Z · obj-O3-rev-385 · review → done (approved with repairs)
- Judged on: the changed paths of all 95 merges since 2026-12-24, each held against what every test file read (records of T-P6-375), and one real change run through the command.
- Repaired, each with a row in the tests:
  1. **The gate and the sentinel shared no record.** `gate.mjs` gave every command `TSL_PARTIAL_OK=1`, and a variable enters the key of a test file. Measured on a change of `packages/smt/src/reify.ts`: 0 of the 20 files of the suite reused in the sentinel's environment, 20 of 20 in the gate's. Now only `run-check.mjs` gets it: 20 of 20 for the sentinel, after a real run of the gate.
  2. **A change of `packages/cli/src/lean/` did not ask for the suites of translate and drt**, whose tests start Lean through it (290 test files read it, T-P6-315 and T-P6-317 were such merges). Two rows.
  3. **The known gap was in this handoff only.** `--list`, a green gate, `--help` and PROTOCOL §9.2 now name the tests left to the sentinel. The gap also holds for `packages/drt/src` (42 test files of cli) and `packages/smt/src` (7), which the entry above does not say.
  4. **A slice of an objective (§16) or a pair could not be gated:** its branch names no task, and `--touches-diff` took one. `--task` and `--touches-diff` take several now; each has to be `done`.
- With it: PROTOCOL §8 M1, M3 and M5 and the row of `.tasks/README.md` as D-35 changed them (left open by T-P6-402).
- What is shared and what is not: the suites of whole packages, run through `heavy.mjs --kind suite` by the author, by the gate and by the sentinel. Not shared: `script-tests` (`--vitest-only` neither reads nor writes records), chosen test files (`digest`, `cli-pins`, `spec-readers`, the quick checks), and a plain `npx vitest run` of an author.
- Refusals: read row by row in `tests/gate.test.ts` (code on main, code beside a plan commit, plan only, red, missing, older tree, uncommitted edit and file, task not done), and two tried in a real worktree (uncommitted edit; task not done).
- Probes: 17 mutants on the refusals, the table and the repairs, all killed (`scripts/hand-mutants.mjs`).
- Trial gate on that change: 12 checks green, `script-tests` red for a true reason (my edit of §8 against a pinned sentence in `tests/check-plan.test.ts`, repaired).
- Regenerated artifacts: unchanged
- Flakes: none
- `pnpm check` → deferred to the sentinel (§9.2)
