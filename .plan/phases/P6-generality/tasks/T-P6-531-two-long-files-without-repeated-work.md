---
id: T-P6-531
title: "The unsound suite keeps Lean's answers, and the replay tests start the command line once for each question"
phase: P6
lane: process
status: done
owner: obj-O3-rev-409
claimed_at: 2026-12-28T16:52Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/front/src/origin.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - "packages/translate/test/support/lean-probe-cache.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "scripts/check-report-claims.mjs"
  - "scripts/check-steps/89-unsound-programs.mjs"
  - "scripts/check-steps/90-report-claims.mjs"
  - "tests/step-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-531 — Two long test files without repeated work

> **Filed 2026-12-28T16:52Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order: both files were red by time in main's full check on 2026-12-28. The point is taken out of T-P6-526. Reviewer: obj-O3-375.

## Goal
`unsound-programs.test.ts` and `analyze-lean-replay.test.ts` do no work twice whose answer is known. No limit of time is raised.

## What was found, by reading only (2026-12-28, main a538f9233)
**unsound-programs: the setup went over 900 s.**
- It extracts and translates two projects: all programs together, and each function in a module of its own. Both are needed: a refusal in one module can depend on code in another, so one project cannot stand for the other. T-P6-397 measured 90 s of processor time for this.
- It then runs Lean twice, each time on one large text with a limit of 600 s. **These two answers are never kept**, unlike those of other probes: the text holds `#eval`, and `probeKey` gives no key to a text that can run code. With the same three imports and no `#eval` it gives one. So both runs are paid again in every check, also when no byte of the text has changed.
- One changed program makes Lean read all of them again, since each run is one text.
- Node runs every program a second time in the other order. That is a row of its own and stays.

**analyze-lean-replay: a row went over 120 s.** The file takes 209 s alone; nearly all of it is starts of the whole command line, 2 to 2.5 s each on the small project.
- The row about the kept workspace has three starts. The third, `--bench` without a project, analyses **the whole corpus** only to see that the folder of the bench is kept too. The second start can ask for the bench as well.
- The row "(f) --bench", 25 s, the longest: two starts, and each analyses the whole corpus and builds two oracles. The row before it builds the oracle of the small project once more.
- The same start with the same arguments, in different rows: Lean side off 4 times, the scripted oracle 2 times, bench with the Lean side off 2 times, the project with faults 4 times where 2 are needed to compare two reports.

## Instructions
1. **Kept answers for evaluated text.** `lean()` takes the lines to evaluate apart from the text. The text is judged by the rule of today, unchanged. A line to evaluate gets a key only when it is one line that calls the one named report of the suite, and that report does nothing but print a value that Lean's types say is pure. Anything else has no key, as today. Rows: a line that reads the clock, a second command in a line, `unsafe` and `implemented_by` in the text, each without a key.
2. **Dropped: smaller texts for the programs alone.** Lean reads one whole text in 13 s; see the handoff.
3. **The replay file:** the three points above. A start that several rows read is made once, by the first row that asks, so that a row alone still works. A row that compares two runs keeps two real runs.
4. Nothing is measured before the coordinator ends the pause for runs.

## Acceptance criteria
- [x] Two runs of `unsound-programs.test.ts` on the same tree: the second starts no Lean for the suite's texts, and every row is green
- [x] A changed line in one program: Lean runs again; the answers are those of a run with `TSL_LEAN_PROBE_CACHE=off`
- [x] The rows of instruction 1, each red without its rule
- [x] No start of the command line with the same arguments twice in `analyze-lean-replay.test.ts`, except where two runs are compared; no row analyses the whole corpus to look at the bench
- [x] What each removed start proved is named in the handoff with the row that still proves it
- [x] Two reports of `analyze` over the whole corpus are compared byte for byte once a day, with the real oracle: step 90 does it in the check that reuses nothing, and no other check pays for it
- [x] The extraction of a program with four times as many modules takes less than five times the steps to name the origins in it; the row is red on the old code, and all recordings are what the front end gives
- [x] No limit of time is higher than before

**Moved to T-P6-526 on 2026-12-28, by the coordinator's decision,** word for word: "Processor seconds and wall time of both files before and after, on a quiet computer". So `done` here says nothing about a saving measured in quiet.
What is known so far was measured on a shared machine and is no answer to it:
- `unsound-programs`, its setup: the 470 single modules 94 s before and 40 s after, 78 and 31 processor seconds. The kept Lean answers: about 26 of 163 processor seconds less, no wall time.
- `analyze-lean-replay`: no number for the whole file before the change. After it 191 s at a load of about 50, with the two forms that the review brought back. Its row over the corpus alone takes 6.4 s before and after, when no oracle has to be built; when one has to, the row took 20.5 s before, and after the change it builds none.

## Out of scope
- Recorded TSIR for the unsound programs: refused in T-P6-397, since these programs change too often
- The number of test files at a time: T-P6-526

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T17:55Z · obj-O3-rev-409 · what really made the setup long; the split is dropped
- **The finding above was wrong in its weight.** Lean's two answers are kept now, and the second run starts no Lean for them. That saves about 26 of 163 processor seconds and no wall time.
- **Each part of the setup of `unsound-programs`, measured with the answers kept:** Node 0.4 s, all programs together 8.4 s, **each program alone 107.7 s**, all else below 1 s.
- **Cause, from a profile:** `localModule` in `packages/front/src/origin.ts` worked out the folder that holds all files of the program anew for each name of the program's own, over every file name. The cost grew with the names times the files. It is a cost of every program with many modules, not of this test.
- **Repair:** the folder is found once for a program, kept beside the list of its paths. The 470 modules: 94 s before and 40 s now, 78 and 31 processor seconds, the same result byte for byte (program and outcomes). Machine not quiet.
- Row in `origin.test.ts`: 15 times the steps for four times the files on the old code, below 5 now.
- **For the gate:** the change of `lean-probe*.ts` is part of the key of every kept Lean answer, so every probe asks Lean once more.

### 2026-12-28T19:42Z · obj-O3-rev-409 · review → done
- **Approved by af5dd0310fcfda82d:** the text of 1f6df5b3c, which stood on 30fe76b2e. Its five commits are equal by range-diff since. `done` confirmed by af5dd0310fcfda82d after two corrections of the table.
- **No saving is measured in quiet.** That criterion is in T-P6-526. The times below are from a shared machine at loads of 40 to 80.

**Kept answers of the unsound suite**
- Lean's part of the two texts: 0.2 s each from the kept answers. After `h03l([1])` became `h03l([7])` in `h03.ts` Lean was asked again for both, 26 and 48 s. A run with `TSL_LEAN_PROBE_CACHE=off` on the same text gave the same output, byte for byte, and so did the kept answers after it. This change gives the output that was there before it, so the trial shows that Lean is asked again, not that another answer comes through.
- Rules of the key, each taken out by hand, red every time in `lean-probe-cache.test.ts`: the rule for texts asked of the terms too; actions; a syntax of the text's own; hidden effects; `extern` in every attribute; a string with a brace; the one plain form of it; strings and comments left out.
- The review found two ways around the rule: a macro behind the braces of an interpolated string, and `attribute [extern …]`. Both are closed, with rows.

**What each removed start of the replay file proved, and what proves it now**
| Removed | Proves it now |
|---|---|
| The scripted oracle a second time; the Lean side off two more times; the bench with the Lean side off once more; the faults twice more | The same start, made once and read by each of these rows |
| The project with a failing build, without the bench, to see that no workspace is left | The run with a failing build and the bench: its folder is empty at the end |
| `--bench --keep-workspace` over the whole corpus | The project with `--bench --keep-workspace`: both workspaces are kept and named |
| The whole corpus twice, once for its oracle and once for `--root` | One run of the corpus with the bench, with a stand-in for `lake`: which oracle is asked for, in which order, and where each is built |
| The corpus's own row building the real oracle | Check-step 90: `analyze` over the corpus builds it, and the step is red when the oracle was not there. `oracle-build.test.ts` has only how `corpusOracle` treats what `lake` answers |
| The default of `--root` | Check-step 90, which gives none |
| Two reports of the bench over the whole corpus, compared | Two reports of the project with the bench, compared here; of the whole corpus with the real oracle once a day, step 90 with `--twice` |

`--project` alone has its own real run in row (e). Two runs with the same arguments are left only where they are compared.

**The folder of a program** is found once: `origin.test.ts` counts the steps, 15 times as many for four times the files on the old code, below 5 now. All 463 recordings were what the front end gives.

**Runs on 1f6df5b3c:** the replay file 33/33; the unsound suite 23/23 without kept answers, asked anew, and from the kept ones; `lean-probe-cache`, `origin` and `report` green. Earlier, with the same scripts and product code: `check-report-claims.mjs --twice` exit 0.

**After the landing** every kept Lean answer is asked for once more, because `lean-probe*.ts` is part of its key.
- **After `done`, approved by af5dd0310fcfda82d (read, not run):** the joint gate was red in `tests/step-record.test.ts`, because step 90 reads `TSL_CHECK_FRESH` since `--twice`. It is red on this branch alone, so it was not the join; I had not run that file. The answer is "harmless", for step 90 only: with `1` no record is read, and `--twice` only adds one `analyze` and one comparison, so a green record made with it holds without it. **This is a reason, not a check: when step 90 does anything else with the variable, for example fewer checks or another input for the report, the reason in `ANSWERED_IN` is no longer true and nothing goes red.**
- **A second red of the joint gate, also of this branch alone:** `packages/front/test/program-config.test.ts` names each test file that writes a `tsconfig.json` without `programConfig`, and the new row of `origin.test.ts` did. It uses the helper now. With the `origin.ts` from before this task the row is still red (15.0 times the calls for 4 times the modules, the limit is 5).
