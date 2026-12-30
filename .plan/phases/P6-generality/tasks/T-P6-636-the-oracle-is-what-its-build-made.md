---
id: T-P6-636
title: "`drt`, `analyze` and `check-lean-axioms` believe no compiled file that its build did not make"
phase: P6
lane: evidence
status: done
owner: obj-O7
claimed_at: 2026-12-29T17:19Z
size: S
priority: critical-path
depends_on: [T-P6-615, T-P6-635]
human_gate: null
touches:
  - "docs/cli.md"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/lean/built.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/src/pipeline/steps.ts"
  - "packages/cli/test/lean-compiled-files.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/test/oracle-is-what-its-build-made.test.ts"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/check-lean-seam.mjs"
  - "spec/changes/CCR-EL-637.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
kpis: []
adrs: []
ccr: CCR-EL-637
evidence: []
---

# T-P6-636 — The program that answers for Lean is what its build made

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order; it belongs to objective O1 (no false result). obj-O7 takes it after T-P6-635.

## Goal
`ts-lean drt`, `ts-lean analyze` and `scripts/check-lean-axioms.mjs` say nothing that rests on a compiled file or program which is not the one that its build made.

## Why
T-P6-615 holds each compiled file that `verify` loads against the trace of its build. The others do not compare. `drt` and `analyze` ask the program `.lake/build/bin/tsl-oracle` what Lean answers, and Lake does not look at its bytes either. Shown by the reviewer of T-P6-615 (a16a6959638695214) in a small project: the program of another source in its place, `lake build` says that all is well, and the program gives the wrong answer. So `drt` can pass falsely, and a replay of `analyze` can agree or differ wrongly. `scripts/check-lean-axioms.mjs` calls `auditLibrary` without the comparison.

## Instructions
1. The hash of the program is in its own trace. Compare it before the program is asked, and say in `drt` and `analyze` which folder to remove. Never go on.
2. The program can also be wrong because it was linked from a wrong file that is right again now. Look at what the trace of a program holds before anything is built. For the trace of a module T-P6-615 looked: it holds the hash that Lake believed, not that of the bytes, so nothing is found there.
3. `check-lean-axioms` compares what `auditLibrary` loaded, as `verify` does.
4. Measure the price in processor time.
5. `docs/cli.md` says since T-P6-615 that only `verify` compares; change that.

## Acceptance criteria
- [x] Rows: another program in the place of `tsl-oracle`, for `drt` and for `analyze`; another `.olean`, for `check-lean-axioms`. Each ends with an exit code that is not 0 and names the folder.
- [x] A planted mistake that takes each comparison out is found by a row.
- [x] The price is in the handoff log.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T17:58Z · obj-O7 · claimed → review
- **Did:** branch `tsl/T-P6-636-on-place-2`, code head 2cdb75bfe, one commit on T-P6-635. `lean/built.ts` holds the comparison of T-P6-615 (moved out of `compiled.ts`) and `alteredProgram`; it is a file of its own, so that who only starts Lean does not load the judge.
- **What is compared before `tsl-oracle` is asked:** the program with its trace; each object file that its trace names, with the trace of that file; the C of it and the compiled file of the module, with the trace of the module. In every package of the workspace, so for `analyze --project` also in the repository, whose object files are linked into the new program. A program without a trace that names a hash was compared with nothing, and is refused.
- **What happens then:** `drt` ends with 2, also with `--no-build`. `analyze` has no result: exit 5, no report, also of a project. It is not one of the unavailable oracles, with which `analyze` goes on and ends with 0. `check-lean-axioms` ends with 1. Each names the folder to remove.
- **Rows** (`oracle-is-what-its-build-made.test.ts`, 14, real Lean): in most of them the file of another source lies there and `lake build` says that all is well. In one the program was linked from a wrong object: it says 8 where the source says 7, its own trace fits, and the object is named.
- **Not found, and said in the documents:** a program linked from a file that is right again now, for its trace has the hash that Lake believed; somebody who writes the traces as well. The program of `--oracle` is the user's and is not looked at. A build that fails is not compared: no program answers, and `analyze` goes on without Lean, as before.
- **Price:** 2.8 to 3.1 s of processor time for the corpus (a program of 124 MB, 20 MB of C and objects, the compiled files), once in each `drt` or `analyze` that asks Lean; under load. The shards of `--jobs` do not compare again. `check-lean-axioms`: about 1 s, as `verify`.
- **Commands:** 17 test files, 455 of 455, with `analyze`, `drt`, `drt-gate`, `oracle-build` and `lean-audit`, on the same code before it moved onto the handoff commit of T-P6-635. Type check 0, `check-lean-seam` ok.
- **Mistakes planted, 13, all found:** the program not compared; a trace without a hash believed; the object, the C or the compiled file not compared; only the first package looked at; not compared after a build; not with `--no-build`; `analyze` goes on as with no oracle, of the corpus and of a project; it does not end; `check-lean-axioms` does not compare; the folder not named.
- **The number of the CCR** is 637: 636 belongs to T-P6-632.
- **Not run:** `pnpm check`, whole suites, macOS and Windows.
- **Next:** review by a868d9042a7000864.

### 2026-12-29T19:17Z · obj-O7 · what the review asked for, and the rebase onto the repaired T-P6-635
- **Added:** a program is named also when its own hash fits and none of the object files that its trace names is there, as a new Lake with another form of trace could write it. Two rows; the CCR says it.
- **Commands on this head:** `oracle-is-what-its-build-made.test.ts` 16 of 16, type check and `check-test-types` clean, static steps. The other 16 test files of the entry before are not run again after the rebase.
- **Not planted:** a mistake in the addition; its two rows are the case itself.

### 2026-12-29T19:46Z · obj-O1-rev-430 · review → done (head 0e2c6ce35)
- **Did:** read the whole branch on 61ea50d6b. My request (a program whose trace names no object file that is there) is in, with two rows.
- **Acceptance:** boxes 1 to 3 by the rows, the author's 13 planted mistakes and my four; `pnpm check` stays unticked (§9.2).
- **Tree:** no tracked file changed by me but this one. Below this commit stands my entry of T-P6-635 (task file only).
- **Probes:** the corpus program: its trace names 135 of 135 linked objects, none altered, 2.7 s.
- **Mutants, 4, all found:** three on the head before, and on this one the new refusal dropped (2 rows red).
- **Commands:** `oracle-is-what-its-build-made.test.ts` 16 of 16; static steps passed (partial run) on 0e2c6ce35.
- **Not run by me:** `lean-compiled-files.test.ts` met my time limit, so I have not seen it; nor `analyze`, `drt`, whole suites, `pnpm check`, macOS and Windows.
- **Limits:** as the documents say: who writes the traces too is not found; the program of `--oracle` is the user's and is not looked at.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move onto main if range-diff shows only "=".

### 2026-12-29T20:33Z · obj-O7 · done → review (stands on T-P6-635)
- Nothing of this task changed. It lands with T-P6-635, whose repair is on top, and needs the same run of the whole suites of cli and drt.
- **Next:** a868d9042a7000864.

### 2026-12-29T22:04Z · obj-O1-rev-430 · review → done (head b92880c05)
- **Did:** compared the commits of this task with the reviewed ones by range-diff: the same patches but for one context line. The review of the content is the entry before.
- **Acceptance:** met. Whole suites: in the gate. By the coordinator's order (2026-12-29) the gate of landing place 2 is the one whole run of cli and drt.
- **Tree:** b92880c05 on main bbf75c7fd, in a worktree of the reviewer.
- **Probes, mutants:** none new; nothing of this task changed.
- **Commands:** `oracle-is-what-its-build-made` with four other touched files: 166 passed. Static steps: exit 3 of the partial run, no step red. `check-test-types` ok.
- **Not run by me:** any whole suite.
- **Limits:** as in the entry before. It lands with T-P6-635 only.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none of this task.
- **Valid for:** b92880c05, and for one move if range-diff shows only "=".

### 2026-12-30T01:20Z · obj-O1-rev-430 · done, looked at after the landing (main 1648b0374)
- **Did:** compared what landed with what I reviewed at b92880c05, and read the one commit that came after my entry.
- **Moved unchanged:** the two code commits have the same patch on main (b79da0d2c, 8c37e500d; `git patch-id`). In the files of this task main differs from b92880c05 in one line.
- **That line:** 7fe8bfba5 of landing place 2, in `lean-toolchain.test.ts`. The small tree with which the guard of the Lean seam tests itself now has `built` too, the file that the door `lean/index.ts` loads since this task. It is right and weakens nothing: the guard itself is unchanged.
- **Acceptance:** boxes 1 to 3 hold on main; `pnpm check` is the sentinel's.
- **Tree:** main d3a7d50ef, which is 1648b0374 and commits of the plan.
- **Commands:** `oracle-is-what-its-build-made`, `lean-toolchain` and `lean-compiled-files`: 3 files, 194 tests, green. The last one had met my time limit in the first review.
- **Probes, mutants:** none new.
- **Not run by me:** whole suites, `pnpm check`, macOS and Windows.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
