---
id: T-P6-757
title: "A build beside it does not end verify without a word: a file that goes or changes while it reads the compiled files is said, and no verdict is given from half a folder"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-31T02:13Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/walled-build.ts"
  - "packages/cli/src/lean/build-store.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/lean/built.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/**"
  - "docs/cli.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-741.md"
  - "vitest.config.ts"
  - "packages/cli/src/lean/settled.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/src/pipeline/defects.ts"
  - "scripts/check-lean-seam.mjs"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/commands/drt.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-741
---

# T-P6-757 — A build beside it does not end verify without a word

> **Filed under PROTOCOL §16** (O7) on the coordinator's order.

## Goal
Who runs `ts-lean verify` while something builds in the same folder gets a right verdict, or is told what happened and what to do.

## Why
- `verify` lists the compiled files under `.lake/build` and then reads each. A build in the same folder replaces files in between. Seen on 2026-12-31 with a file made to vanish at that moment, in a small project with a proof library: `TsLean/Array.olean` is gone when `copyListed` reads it, and `verify` ends with a stack trace of Node (`ENOENT`), exit code 1 and no report. Without the vanished file the same project passes.
- The marks of the compiled files (`workspaceMarks`) list and read in the same way.
- It fits the run of 2026-12-31 at 02:10:07 that ended without a report while a build was writing in that folder (T-P6-753). That this was the cause is not proven.

## Scope
1. Every place in `packages/cli/src` that lists files of a build and then reads them is found and named here. A file that is gone, or that changes while it is read, does not get out as an error of Node.
2. `verify` looks again a few times. When the folder does not come to rest it says which folder changes under it and that a build is probably running there, and ends without a verdict and without a report, with the exit code of a run that has no result (5). Exit code 1 says that the verdict is `fail`; today a crash has it too.
3. A file that is half written when it is copied counts like one that vanished: what was read fits together, by the hashes in the traces of the builds (T-P6-615), or there is no verdict.
4. Any unexpected error of `verify` ends with a message and exit code 5, or 4 when it is one of ts-lean itself, not only this one. No report or digest of an earlier run stays at the path that was given, where a caller could take it for the new answer. A usage error leaves it; a missing Lean does not (coordinator).

## Acceptance criteria
- [x] A row: a compiled file vanishes once between the listing and the reading; the verdict is the one without it.
- [x] A row: files vanish each time; `verify` names the folder, ends without a verdict, and no stack trace is printed.
- [x] A row: a compiled file is half written when it is copied; no verdict is given from it.
- [x] The same for the marks before and after the build of the proof library.
- [x] A row: another unexpected error, with a report of an earlier run at the path: a message, exit code 4 or 5, and no file there.
- [x] `docs/cli.md` says what the exit codes mean.

### 2026-12-31T04:57Z · obj-O7 · claimed → review
- `lean/settled.ts`: a look at a folder that others write in. When a file is gone, or is not the one of its trace, the whole look is made again, after 0.1 to 1.5 s, six looks in 3.1 s. When two looks after each other find the same misfit, that is damage and no build: the finding of T-P6-615 stays as it was. When it does not come to rest: `FolderChanges`.
- The places that list and then read: `oursWith` and the copies for the proof library (`walled-build.ts`), the marks before and after its build (`compiled.ts`), the comparison with the traces (`built.ts`, which `drt`, `analyze` and `check-lean-axioms.mjs` use too).
- `oursWith` holds what it copied against the traces. At the end `unmoved` hashes the compiled modules of the repository that a build saw once more: about 0.5 s for the 30 modules of `TsLean`.
- Exit codes (CCR-EL-741): an error of the system is no result, 5; any other that nobody expected is 4, with its stack; so is a report that contradicts itself, which was 1. Exit 1 always comes with a report.
- **Changed behaviour, with the yes of the coordinator:** where the marks find that another program replaced a compiled file of the repository while the proofs were behind a wall, `verify` gives no result (5). It was a `fail` that said that a new start is safe. The next run judges the file that stayed. Without a wall the proofs themselves can have done it, so that stays a failure.
- An old report and digest are removed once a check was asked for, also when Lean is missing; after an error of usage they stay. One row each. Only a regular file goes; of a link, the file that it leads to; nothing under `/dev` or `/proc`.

**Not proven.** The error of 02:10:07 that led to this task was forced again at the same place by a file that vanishes. That another build did it that night is likely, and nobody saw it.

**Mistakes made on purpose** in the code that only reads and answers: seven. Five were red at once: a copy that is not held against its traces; marks that look once; no look at the end; an error of the system called ours; an unexpected error that goes out as it came. Two got through: a wrong file at the last look that is taken though it changed, and a replaced file that the marks find and that is a failure as before. Each got a row, and is red with it. The removal of the old report was not altered, by order: its rows are seen green only.

**Run, green:** on `1e5a0ffa9`, whose base is main f327b78e1, each file alone or in vitest as the record run chose: `build-beside` 10, `lean-toolchain` 169, `lean-compiled-files` 14, `walled-build` 22, `verify-interrupt` 13, `a-defect-is-loud` 26, `oracle-is-what-its-build-made` 16: 270. Two of them (`a-defect-is-loud`, `lean-toolchain`) count from the run before on the same commit. `static-steps`, `source-readers`, the types of the packages and of the tests, the seams, the checks of the spec, the readers of the gate. The first run on this commit was red in `lean-compiled-files` (the hash that Lake writes) and in `oracle-is-what-its-build-made` (`analyze --project`): the Lean files here were compiled before the rebase. After `lake build` both are green; for the second row the old build is the likely reason and was not looked for further. On an earlier commit of the branch, before the rebase: `kept-library` 11, `verdict` 75, `vitest-projects` 13, `axiom-audit`, `lean-wall`.
**Not run:** the whole suite of `packages/cli`, `affected`, and the join with T-P6-627 and T-P6-759, which came to main after it (git joins them without a conflict).

### 2026-12-31T05:38Z · obj-O7 · review → review, after the first reading
Both findings of the review were right, and are repaired. Rebased onto main dcc41cafb, with T-P6-627 and T-P6-759.
- **A module that is away when the folder is listed** gave a `fail` with a report. `oursWith` now holds its listing against the modules that it needs: a missing `.olean` or `.trace` is a file that is gone, so it looks again and at the end says `FolderChanges`. The copy of a package that was built outside, such as the generated library, is held at the end against what lies there: another file, or one that the copy has not, is no result. It does not look again for that one: the run is lost. This copy is made only when no store of builds is used; with a store the library is built behind the wall itself.
- **An old report that can be written and not removed** ended the run. It is emptied now. Only when that fails too, there is no result, and the message says that the old one is still there.
- `/dev/shm` and other files below `/dev` are treated like any file; only `/dev/stdin`, `/dev/stdout`, `/dev/stderr`, `/dev/fd/` and `/proc/` are left alone. The help of `drt` names exit 5.
- Four rows. The two for a module that is away are red on the code before (exit 1 with a report). The two for the old report are seen green only.
- Left as it is: `check-lean-axioms.mjs` ends with a stack trace when the folder changes; it is not 0.

**Run, green,** on 508f7e3b9, each file alone: `build-beside` 14, `lean-toolchain` 169, `lean-compiled-files` 14, `walled-build` 22, `verify-interrupt` 13, `a-defect-is-loud` 26, `oracle-is-what-its-build-made` 16: 274. `static-steps`, `source-readers`, types, seams, the checks of the spec, the readers of the gate.
**Not run:** the whole suite of `packages/cli`, `affected`, a report that is a mount of its own in a container.

### 2026-12-31T06:02Z · obj-O7 · review → review, after the second reading
- **The copy of the generated library was held by its `.olean` files only.** With a `.trace`, `.ilean` or `.hash` away while it was copied, the build behind the wall failed and `verify` said `fail`. Now each file that lies there at the end and was not copied is no result. Only the marks `*.nobuild` do not count: a `lake build --no-build` beside the run leaves them.
- Two rows: the trace away, red on ce1b3ebe4 (exit 1); and a run without a store in which nothing is away, which passes, so nothing that `verify` writes there itself is taken for such a file.
- **Run, green,** on bd6d0b237, each file alone: `build-beside` 16, `walled-build` 22, `lean-toolchain` 169, `lean-compiled-files` 14: 221. `static-steps`, `source-readers`, test types, seams. **Not run again** since the reading before: `verify-interrupt`, `a-defect-is-loud`, `oracle-is-what-its-build-made`, which do not reach the changed lines by their purpose; the whole suite of `packages/cli`, `affected`.

### 2026-12-31T06:20Z · obj-O1-rev-430 · review → done (head 0eb9f23f4)
**Did:** Read the whole change in three rounds. Approved at this head. What the first two rounds found is repaired: a compiled file that is away in the listing gave a `fail`; an old report in a closed folder stopped the run; a `.trace` or `.ilean` of the generated library that is away while it is copied gave a `fail`.
**Acceptance:** all six criteria are met, each by a row or by `docs/cli.md`.
**Tree:** nothing was changed by me but this file.
**Probes:** on one small project with a proof library, with names hidden from `fs.readdirSync` in chosen listings, without a store:
- `TsLean/Array.olean` or `Array.trace` away once: exit 0. Away for good: exit 5, no old report (at ce1b3ebe4).
- `.trace`, `.ilean`, `.olean.hash` of the generated library away while it is copied: exit 5 at this head, exit 1 at ce1b3ebe4. Nothing away: exit 0.
- An old report in a folder without write right: written on a green run, emptied without a verdict. When the file cannot be written either: exit 5, the message says that it is still there, and it is unchanged. In `/dev/shm`: removed (at ce1b3ebe4; `removeOld` is the same since).
- `removeOld` read for what it can delete: only the path that was given, or where its link leads, and only a regular file.
**Commands:** at this head `build-beside` 16 and `walled-build` 22, green, one file at a time; `static-steps` passed; `check-plan` without an error. At ce1b3ebe4 `build-beside`, `lean-compiled-files` and `lean-toolchain`: 197, green. A first run at this head, both files at once, was ended by my own memory limit of 6 GB and says nothing about the code.
**By the author, not repeated by me:** `lean-toolchain` and `lean-compiled-files` at bd6d0b237, `source-readers`, the seams, the rows red on the code before, the seven mistakes made on purpose.
**Not run by me:** the whole suites of `packages/cli`, drt and features: whole suites: in the gate. No mistakes on purpose.
**Limits:** that `verify` itself adds no file to the generated library after the copy is shown on small projects only. If a larger one does, it ends with exit 5 and names the file. A report that is a mount of its own was not tried.
**Recordings, regenerated artifacts, flakes, baseline-only:** none.
**Valid for:** this head, and a move of it that `git range-diff` shows with "=" only.

### 2026-12-31T07:28Z · obj-O7 · done → review, after a red row in the landing gate
- **Red:** `lean-wall.test.ts`, "a compiled file of a generated module that a library puts beside its own gives no claim": exit 5 where 1 is right. The library itself had put the file into its own build folder, behind the wall. The audit had the exact finding, and then the look at the marks took the file for that of another build and threw. A new start would have ended the same way each time. I had not run this file on the branch.
- **Repaired** in 59bc6d7ee: `walledBuilds` keeps the mark (hash, inode, size, time) of each file that it puts into a package. A compiled file that changed between the two marks and is still exactly that one is a finding, as before this task. Any other is no result.
- **New in the same row:** the same file written once more, with the same bytes, after Lean has read it: exit 5, and the message names it.
- **Run, green,** at that commit: `lean-wall` 31, types, test types. The other test files that put something into a build folder run one by one after this commit.

### 2026-12-31T07:38Z · obj-O1-rev-430 · review → done (head c54b8f7b6)
**Did:** Read the repair after the red row in the landing gate. Approved. My earlier entry holds for the rest.
- A changed compiled file is now asked for: is it still exactly the one that a build of this run put there (hash, inode, size, time of the last change)? Then it is a finding, exit 1, which a new start finds again. Otherwise another build put it, exit 5. The question chooses between these two only, so neither answer can become a `pass`.
- The mark is made of the bytes that were copied and of the state of the new file. A file that somebody exchanges between the copy and the mark fits neither, so it counts as another build's.
- A file that lay in the package before and that the build of this run took away is a finding too, as before the task.
**Acceptance:** as before; the row of `lean-wall` holds both sides now.
**Tree:** nothing was changed by me but this file.
**Probes:** none by hand in this round; the second half of the new row is the trial I would have made.
**Commands:** at c54b8f7b6, each file alone: `lean-wall` 31, `build-beside` 16, `walled-build` 22, green; `static-steps` passed. `check-plan`: no error.
**By the author, not repeated by me:** types, test types, the other test files of cli that touch a build folder.
**Not run by me:** the whole suites of `packages/cli`, drt and features: whole suites: in the gate. No mistakes on purpose.
**Limits:** `leftSo` takes the first `/.lake/build/` in a path. In a workspace that itself lies below such a folder a finding would end as exit 5; no result is given there, and no wrong one.
**Recordings, regenerated artifacts, flakes, baseline-only:** none.
**Valid for:** c54b8f7b6, for f6e928e77, which has the same two commits (`git range-diff` shows "=" only), and for a further move of which that is true.
