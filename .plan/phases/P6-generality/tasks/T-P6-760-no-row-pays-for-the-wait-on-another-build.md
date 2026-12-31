---
id: T-P6-760
title: "No test row pays from its own time limit for the wait on another build of the shared Lean folder"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-31T02:41Z
size: S
priority: critical-path
depends_on: [T-P6-754]
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "packages/cli/test/optional-null-against-node.test.ts"
  - "packages/cli/test/declaration-levels.test.ts"
  - "packages/cli/test/walled-build-without.test.ts"
  - "packages/cli/test/walled-build-twice.test.ts"
  - "packages/cli/test/verify-shipped-project.test.ts"
  - "packages/cli/test/verify-shipped-again.test.ts"
  - "packages/cli/test/proven-needs-extraction.test.ts"
  - "packages/cli/test/analyze-lean-replay-real.test.ts"
  - "packages/cli/test/analyze-lean-replay-build.test.ts"
  - "tests/stryker-lean-skip.test.ts"
  - "packages/cli/test/build-beside.test.ts"
  - "packages/cli/test/drt-filled-objects.test.ts"
  - "packages/cli/test/list-with-a-hole.test.ts"
  - "features/ts_lean_analyze_s51.steps.test.ts"
  - "features/ts_lean_drt.steps.test.ts"
  - "features/ts_lean_verify.steps.test.ts"
  - "features/ts_lean_verify_s42_s44_s60.steps.test.ts"
  - "features/ts_lean_verify_s43.steps.test.ts"
  - "features/ts_lean_verify_s45.steps.test.ts"
  - "features/ts_lean_verify_s57.steps.test.ts"
  - "features/ts_lean_verify_s58.steps.test.ts"
  - "features/ts_lean_verify_s59.steps.test.ts"
  - "features/ts_lean_verify_s61.steps.test.ts"
  - "packages/cli/test/analyze-class-objects.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/analyze-type-valid.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/compiled-fixpoint.test.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/test/dates-against-node.test.ts"
  - "packages/cli/test/derived-class-constructor.test.ts"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
  - "packages/cli/test/drt-class-type-positions.test.ts"
  - "packages/cli/test/drt-closure-at-its-place.test.ts"
  - "packages/cli/test/drt-derived-field-names.test.ts"
  - "packages/cli/test/drt-dropped-void.test.ts"
  - "packages/cli/test/drt-exact-optional-field.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/drt-generic-type-declarations.test.ts"
  - "packages/cli/test/drt-literal-tag-unions.test.ts"
  - "packages/cli/test/drt-post-state.test.ts"
  - "packages/cli/test/drt-primitive-unions.test.ts"
  - "packages/cli/test/drt-record-member-union.test.ts"
  - "packages/cli/test/drt-record-wider-value-plain.test.ts"
  - "packages/cli/test/drt-tag-of-an-encoded-variant.test.ts"
  - "packages/cli/test/drt-thrown-constants.test.ts"
  - "packages/cli/test/drt-thrown-dictionary.test.ts"
  - "packages/cli/test/drt-types-of-a-module-cycle.test.ts"
  - "packages/cli/test/drt-uncaught-syntax-error.test.ts"
  - "packages/cli/test/drt-variant-shape-collision.test.ts"
  - "packages/cli/test/drt-zones.test.ts"
  - "packages/cli/test/effect-gate-corpus.test.ts"
  - "packages/cli/test/effect-oracle-port-data.test.ts"
  - "packages/cli/test/every-name-has-an-owner.test.ts"
  - "packages/cli/test/gave-up.test.ts"
  - "packages/cli/test/lean-wall-reach.test.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "packages/cli/test/libraries-against-node.test.ts"
  - "packages/cli/test/library-takes-no-part-cli.test.ts"
  - "packages/cli/test/merged-values.test.ts"
  - "packages/cli/test/model-stops.test.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/proven-limits.test.ts"
  - "packages/cli/test/proven-needs-every-step.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/statement-assumptions.test.ts"
  - "packages/cli/test/theorem-notes-on-screen.test.ts"
  - "packages/cli/test/two-numbers.test.ts"
  - "packages/cli/test/verify-interrupt.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/walled-build.test.ts"
  - "packages/cli/test/written-export.test.ts"
  - "packages/cli/test/zones-against-node.test.ts"
  - "packages/drt/test/clock-reads.test.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "packages/translate/test/effect-data-channel.test.ts"
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/minus-zero-census.test.ts"
  - "packages/translate/test/oracle-native.test.ts"
  - "packages/translate/test/oracle-post-state.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "scripts/lib/test-reuse.mjs"
  - "tests/check-steps-empty.test.ts"
  - "tests/generality-proofs-step.test.ts"
  - "tests/lean-of-recordings.test.ts"
  - "tests/shared-lean.test.ts"
  - "tests/support/shared-lean.d.mts"
  - "tests/support/shared-lean.mjs"
  - "tests/test-reuse-changes.test.ts"
  - "tests/tsl-census-e2e.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-760 — No test row pays from its own time limit for the wait on another build of the shared Lean folder

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. Found by landing place 1.

## Goal
A test that builds in the Lean folder of the worktree is not red because another check of the same gate builds there. The wait for the lock counts in no row's limit. The build itself does.

## Why
In the gate of place 1 (2026-12-31, 02:31 UTC) `packages/cli/test/analyze-lean-replay.test.ts` was red alone. Its output says: `lake build tsl-oracle has waited 10 s for another build in …/tsl-landing-1: process 4120472, … lake build TsLean.Tests`. The row "corpus mode resolves the oracle lazily …" has a limit of 120 s and was red after 120,043 ms. Two more rows of the file fell with it. In two earlier gates the same file was green (38 tests).

T-P6-754 had the same cause in `tests/stryker-lean-skip.test.ts`, but its repair does not fit here: that test needs nothing of the library, so it got a workspace of its own. The wait was not taken out of a limit there.

## What is known
- A build whose targets are all built takes no lock and waits for nobody (`quick` in `packages/cli/src/lean/build-lock.ts`). So only a file whose target is not built yet can wait.
- Candidates by their source: `analyze-lean-replay`, `drt-gate`, `effect-gate-corpus` (cli), `oracle` (translate), the 308 files that import `lean-probe`, the steps of `features/`, and the tests that start `analyze`, `drt` or `verify`. How many of them can really wait is not known.

## Plan
1. The list: every test that builds in the shared folder, from what the tests do and not from a search in their text alone, with the target and the limit that it runs under.
2. One way for all of them. To be tried first: the shared targets are built before the rows, in one place that waits for the lock without a limit and gives the build its own. The rows then find them built.
3. `build-lock.ts` and the limits of the product stay as they are.

## The list, and how it was found
From the records, which hold every file that a measured test file looked at. A file that takes the lock of a build (`flock`) and looks into `.lake/build/` of the worktree builds there. On 2026-12-31 these were 80 files. Three more came with landings while this was made: `list-with-a-hole`, `drt-filled-objects` and `build-beside`; the same look at the records found them. The last look before the landing, found one more, `declaration-levels`; T-P6-735 split seven others off files of the list. A file that runs only in vitest has no such record, so the list does not see it.

`await sharedLean(...)` stands at the top of 93 test files, with the targets that their rows build: the 83 of the table, and ten step files of `features/` (`ts_lean_drt` with `tsl-oracle`, `ts_lean_analyze_s51` with `TsLean`, the eight `ts_lean_verify*` with `TsLean` and `TsLeanJudge`). The files that import `lean-probe.ts` get it from there, only when somebody builds in the folder at that moment (`sharedLeanIfBusy`).

| targets | files | which |
|---|---|---|
| `TsLean` | 37 | analyze-type-valid, clock-reads, date-zones, dates-against-node, derived-class-constructor, drt-blind-spots, drt-class-heritage, drt-class-member-kinds, drt-class-type-positions, drt-closure-at-its-place, drt-derived-field-names, drt-dropped-void, drt-exact-optional-field, drt-filled-objects, drt-generic-type-declarations, drt-literal-tag-unions, drt-post-state, drt-primitive-unions, drt-record-member-union, drt-record-wider-value-plain, drt-tag-of-an-encoded-variant, drt-thrown-constants, drt-thrown-dictionary, drt-types-of-a-module-cycle, drt-uncaught-syntax-error, drt-variant-shape-collision, drt-zones, effect-data-channel, effect-oracle, effect-oracle-port-data, lean-of-recordings, libraries-against-node, oracle-native, oracle-post-state, written-export, zone-window, zones-against-node |
| `TsLean`, `TsLeanJudge` | 28 | analyze-class-objects, axiom-audit, build-beside, compiled-fixpoint, cross-module-ref, declaration-levels, gave-up, generality-proofs-step, lean-wall, lean-wall-reach, library-takes-no-part-cli, list-with-a-hole, merged-values, model-stops, module-isolation, oracle-build, overloaded-declaration, proven-limits, proven-needs-every-step, proven-needs-extraction, statement-assumptions, theorem-notes-on-screen, tsl-census-e2e, two-numbers, verify-interrupt, walled-build, walled-build-twice, walled-build-without |
| `tsl-oracle` | 7 | analyze, analyze-lean-replay, analyze-lean-replay-build, analyze-lean-replay-real, drt-gate, effect-gate-corpus, oracle |
| `TsLean`, `TsLeanCorpus`, `TsLeanProofs`, `TsLeanJudge` | 4 | verify, verify-shipped-again, verify-shipped-build, verify-shipped-project |
| `TsLean`, `TsLeanCorpus` | 2 | check-steps-empty, lean-reserved-names |
| `TsLean`, `TsLeanCorpus`, `TsLeanJudge` | 1 | every-name-has-an-owner |
| `tsl-oracle`, `TsLeanJudge` | 1 | report |
| `tsl-oracle`, `TsLeanProofs`, `TsLeanJudge` | 1 | verify-project |
| `TsLeanCorpus.Apps.TaggedDataUnion` | 1 | adapter-effect |
| `TsLean`, `TsLean.Tests.MinusZero` | 1 | minus-zero-census |

## The way
`tests/support/shared-lean.mjs` runs while the file is loaded, before a row has begun. It asks Lake whether the targets are built (`--no-build`); then it waits for nobody. Else it waits for its turn and for the lock of the folder without a limit, says every 10 s what it waits for, and builds with a limit of its own, 900 s, the one that `ts-lean drt` gives the oracle. A target that is missing or broken fails with the output of Lake.

What stays open:
- `sharedLeanIfBusy` looks once. A build that begins after that look and before the first row can still cost a row its time.
- `verify` reads the times of all compiled files of the folder. In a new worktree `verify-shipped-build` was red alone once, because `verify.test.ts` was building `TsLeanProofs` there for the first time and a file was gone between the listing and the look (`ENOENT … TsLeanProofs/VisibleFields.olean`, `packages/cli/src/lean/compiled.ts:42`). That file and `verify-project` now have `TsLeanProofs` built before their rows. The product is as it was, so `verify` can meet this wherever somebody else builds in the same folder.

## Acceptance
- [x] The list is in this task, with the way in which it was found
- [x] A row holds the lock on purpose for longer than the limit of the row that needs the build, and that row is green; before the change it is red
- [x] A build that itself takes too long is still red, and says so
- [x] A run of the one file by hand, without the gate, works in the same way
- [x] A target that is missing or cannot be built still fails with its own message, never with a silent wait without end
- [x] No limit was made longer to get there
- [x] A new test that builds in the shared folder without this way is named by a check, or the task says why that cannot be
- [ ] `pnpm check` exits 0

## Handoff log

### 2026-12-31T08:39Z · a091-successor-2 · claimed → review
- Did: `tests/support/shared-lean.mjs`, and `await sharedLean(...)` in 85 test files; `lean-probe.ts` calls `sharedLeanIfBusy`. In `scripts/lib/test-reuse.mjs` a test file that runs alone, takes the lock of a build and looks into `.lake/build/` of the worktree without the helper is red, and the line names it. `build-lock.ts` and every limit are as they were.
- Acceptance on e38d3fc7f: the gate parts `static-steps`, `source-readers`, `guards` and `source-rows` green, and 207 tests in 7 files, all run alone: test-reuse 117, list-with-a-hole 32, test-reuse-changes 22, build-beside 16, vitest-projects 13, shared-lean 5, drt-filled-objects 2. Before the move onto today's main, on 773044b7d, also two-numbers 78, verify-project 8 and verify-shipped-build green alone.
- Red before: the first row of shared-lean runs the same test without the helper and expects it to end at its limit; the row of the check with `test-reuse.mjs` of T-P6-765 is red.
- **Not all 85 files were run by me on this head.** The suites of the landing's gate run them.
- What the check does not see: a file that runs only in vitest is not measured. By the records of main (b9b81e9f2) no other file builds there without the helper; 65 of 1,321 files have no such record, and of those it says nothing.
- The files of Lean ran without a key in my worktree, because it holds compiled files of an older base (`TsLean.Examples.*`, `TsLean.Tests.Backward`). In the folders of the landings the same files have their keys, and a worktree without this change lost one for the same reason.
- T-P6-735 moves rows into seven new files that need the helper too. Agreed with its reviewer ab8aa09ce4c03d8c2: whoever lands second takes it over.
- Open: the small race of `sharedLeanIfBusy`, and `verify` reading a folder in which somebody else builds, both as described above.
- Not run: `pnpm check`, and no gate of the merged tree.
- Kind of change: wide in files, three lines in each; for the reviewer to say.
- Tree: e38d3fc7f before this entry, on T-P6-749 and T-P6-765 as they stand on main 8e4a807dd
- Baseline-only: no
- Probes: none
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: e38d3fc7f
- Deviations: none
- Next: T-P6-744 (B).

### 2026-12-31T08:50Z · a091-successor-2 · review, after the first reading
- 409291429, found by the reviewer a16a6959638695214: `minus-zero-census.test.ts` imported the helper itself, which starts processes, and so fell out of the files that the mutation run keeps. It has it from `lean-probe.ts` now. The list is that of main but for `instance-nils.test.ts`, which this base does not have yet; a line in `tests/stryker-lean-skip.test.ts` holds the file there.
- The comment of the check names what it does not see: a file that has the helper from `lean-probe.ts` and builds another target than `TsLean`. None does today.
- On 409291429: the four gate parts green, 65 tests in 5 files: test-reuse-changes 22, recursive 20, stryker-lean-skip 17, shared-lean 5 (from its record of e38d3fc7f), minus-zero-census 1.
- Before the landing, by obj-O3: `packages/cli/test/optional-null-against-node.test.ts` of T-P6-766 gets `await sharedLean("TsLean")`, and the records are asked once more for files without the helper.
- Kind of change: wide (the reviewer).
- Evidence: 409291429

### 2026-12-31T14:25Z · a091-successor-2 · review, on the main with T-P6-735 and T-P6-778
- Did: the ten commits stand on main c641c0b5f, without the copies of T-P6-744, 749 and 765 that were below them. Eight more test files have the helper. Seven were split off by T-P6-735: `analyze-lean-replay-build` and `analyze-lean-replay-real` (`tsl-oracle`), `proven-needs-extraction`, `walled-build-twice` and `walled-build-without` (`TsLean`, `TsLeanJudge`), `verify-shipped-again` and `verify-shipped-project` (all four targets). One came to main with T-P6-318: `declaration-levels` (`TsLean`, `TsLeanJudge`). The table above holds them; it is made from the files themselves.
- The records, asked once more on 2026-12-31 at 15:07: 1,338 test files on main, 1,273 with a record, none builds in the shared folder without the helper. Of the 65 without a record this says nothing.
- `optional-null-against-node.test.ts` of T-P6-766 is not on main yet, so it is not in this branch, though its path stands in `touches` and in the entry of 08:50Z. Whichever of the two tasks lands second brings `await sharedLean("TsLean")` for it; else the check of this task names the file red. Its author ae7abec53ee039d37 has the lines.
- Acceptance on ec74da992: the four gate parts green, and 2,034 tests in 98 files green. These are all test files that the branch changes, and those of the check. All 98 ran alone, none was reused, none was red.
- Not run: `pnpm check`, no gate of the merged tree.
- Tree: ec74da992 before this entry; base c641c0b5f
- Evidence: ec74da992

### 2026-12-31T14:27Z · obj-O1-rev-262 · review → done
- **Approved:** 7c95a3f0b; the code is ec74da992, only this file differs.
- **Kind of change:** wide (PROTOCOL §9.2): the start of 93 test files, `lean-probe.ts` and a new red in `scripts/lib/test-reuse.mjs`. **Open when I write this:** on the joined head the whole suites of cli, drt, front and translate, the script tests, the features and the four gate parts. The landing merges only when they are green.
- **Read:** the helper, its rows and the check at cf6aa077b, and now the difference to it. The commits that I had read are the same on the new base; the two new ones add the same three lines to eight test files, with targets that fit the libraries their rows build.
- **By me on main ef96e3325 with this branch joined:** no conflict. Of the test files that changed or came on main after the base of this branch, none builds in the shared folder without the helper.
- **By the author, counted by me in the output files:** 98 files with 2,034 tests on ec74da992, all green, each run alone and none reused. All 96 test files that the branch changes are among them. `static-steps`, `source-readers`, `guards` and `source-rows` green on the same head.
- **What the check does not see:** a file without a record (65 of 1,338), and one that has the helper from `lean-probe.ts` and builds another target than `TsLean`; none does today.
- **T-P6-766:** whichever of the two lands second brings `await sharedLean("TsLean")` for `packages/cli/test/optional-null-against-node.test.ts`; without it the check names that file red. The same holds for `packages/cli/test/assumptions-shown.test.ts` of T-P6-312.

### 2026-12-31T14:53Z · obj-O1-rev-430 · review of the repair → done
- **Approved:** a0df872de. a16a6959638695214, who approved 72e76c3b8, can no longer be reached. I read only the difference to that commit: one path, `tests/support/shared-lean.mjs`, in the `when` of the row `features` in `scripts/lib/gate-rules.mjs`. Ten feature files import it. His entry above holds for the rest; I did not review that again.
- **Why:** `gate-readers` was red in the gate of place 1. A gate would not have run the features when the helper changes.
- **By me:** `node scripts/check-gate-readers.mjs --any` names the helper on 72e76c3b8 and no more on a0df872de, where it exits 0 now (1273 of 1273 test files with a record). `tests/gate-table.test.ts` 59 and `tests/gate-readers.test.ts` 35 tests green on a0df872de.
- **A second finding, gone without a change:** the check also named `scripts/lib/file-time.mjs` for the features. Only their records of a run on ec74da992, together with 88 other files, have it. Those that the author made on a0df872de with the features alone do not, nor did the check of place 1 name it on be857b503. That the mixed run brought it there fits, and is not proven.
- **By the author:** the 11 test files that read `gate-rules.mjs` 396 tests, the features 231 tests, green; of the 15 feature files 9 ran, 6 were reused, and one of those, `ts_lean_drt`, was measured anew.
- **Open:** what the entry above leaves to the landing, on the joined head.
