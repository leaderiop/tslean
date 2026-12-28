---
id: T-P6-459
title: "`analyze` leaves out the comparison with Lean when its oracle is missing or was killed, exits 0, and only the report file says it"
phase: P6
lane: evidence
status: done
owner: obj-O7
claimed_at: 2026-12-28T02:44Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/test/lean-comparison.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/drt-nothing-compared.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "docs/cli.md"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/analyze.test.ts"
  - "scripts/check-report-claims.mjs"
  - "spec/changes/CCR-EL-485.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-485
---

# T-P6-459 — What was left out is on the terminal

> **Filed 2026-12-28T02:44Z under PROTOCOL §16** by obj-O7, a slice of O9, on the coordinator's order. Found while T-P6-448 looked at a Lean without memory.

## Goal
Who reads the terminal of a command knows which comparison did not happen, why, and what to do about it.

## Why
`ts-lean analyze --project p --oracle /nonexistent` prints its verdicts and exits 0. That Lean was compared on none of the 4 counterexamples is only in the report file, and the reader takes the run for a comparison that passed. The same when Lean was killed for lack of memory.

## Read first
- `analyzeRun` in `packages/cli/src/commands/analyze.ts`; EL-COMP-010 §7; `comparedLines` in `commands/drt.ts` (T-P6-411)

## Instructions
1. `analyze` says beside its results on how many counterexamples Lean was compared, and for the others the cause and the way out.
2. A table of every part of `analyze`, `verify`, `drt` and `report` that can be left out without a word; each silent one gets a line and a test, or a line under O9.
3. No exit code changes here. What each mode does today goes to the coordinator first.

## Acceptance criteria
- [x] `npx vitest run packages/cli/test/lean-comparison.test.ts packages/cli/test/analyze-lean-replay.test.ts packages/cli/test/report.test.ts packages/cli/test/drt-nothing-compared.test.ts packages/cli/test/verify-project.test.ts` → exit 0, red before
- [x] Hand-applied mutants of each new branch are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The exit code of `ts-lean report` and of check step 90 for an analysis without Lean: the coordinator decides.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T02:44Z · obj-O7 · claim
- Branch `tsl/O9-said-on-the-terminal`, worktree `../tsl-O9-said`, on main at 86f2a4f0d. `commands/verify.ts` gets two lines in `finish`; T-P6-415, 429, 439, 441 and 454 hold it, so it is not in `touches`.

### 2026-12-28T05:12Z · obj-O7 · claimed → review, head 63c96b608
- `analyze` and `report` say on how many counterexamples Lean was compared, and for the others why not and what to do.
- A throw in the translator was hidden by `analyze` alone: the line names the fault as one of ts-lean and the functions that were then read from the TSIR, and the report has `summary.translatorFailure`. `verify` fails at its translate step and `drt` ends with an uncaught error, both with exit 1, so step 90 fails there already.
- A second silent case: a program that the translator refuses as a whole. It gives no table and does not throw, so `analyze` read every function from the TSIR without a word. It has a line of its own.
- Modules outside `apps/` are named by `analyze` and `drt`; the corpus has none today. `drt --no-build` says that it takes the oracle as it was last built. `verify` says when nothing was compared with Node.
- No exit code changes.
- Tests: `lean-comparison`, `report`, `analyze`, `analyze-lean-replay`, `drt-nothing-compared` and `verify-project` pass. 11 mutants: two survived, got rows, and are killed. All quick checks of the gate but `plan-state` are green on this head.

**Second part, after T-P6-429 is on `main`:** check step 90 fails when the report of `analyze` counts "oracle unavailable" or a crash, or has a `translatorFailure`, and says which; one row with an oracle that is killed in `analyze` only.

### 2026-12-28T05:26Z · obj-O1-rev-262 · review
- Result: approved at 63c96b608, except for my repair 09bcd5e8f on `tsl/T-P6-459-review`, which somebody else reads. Status stays `review` until then and until the second part is decided.
- Repaired, rows first and seen red: 1. `report` ended with a TypeError on an `--smt` document with a damaged Lean side or a row `null`, where it gave its verdict before. It says now that the side cannot be read. 2. A message of several lines was printed as several, and a line of it could read as a result.
- Checked: "the translator refused the whole program" is said only then: in 61 projects of the fixtures with 2,831 functions the table of the translator lacks none.
- Tests: the six files of the task, 187, green at 63c96b608; report, lean-comparison and analyze, 119, green with the repair; types and lint clean. The author's mutants I did not repeat.

### 2026-12-28T05:37Z · obj-O7 · the repair of the review is read and taken, head 09bcd5e8f
Both parts are right: a damaged row is read by the check that `claims.ts` already has, and a message stays in its line. `tsl/O9-said-on-the-terminal` stands on 09bcd5e8f now, and the second part continues from it, after T-P6-429 is on `main`.

### 2026-12-28T07:53Z · obj-O7 · second part, and rebased on main; head c03208212, for review
Branch `tsl/O9-said-on-the-terminal`, four commits on fcb5325dd; the last one is new.

**Step 90.** `check-report-claims.mjs` without an argument reads the report of `analyze` too (`uncomparedViolations`). It fails, with the functions named, when the oracle was unavailable, when it died, when the translator threw, and when no counterexample at all was compared. `analyze` keeps exit 0 (EL-COMP-010 §7).
- Row: the real `analyze` on the fixture `analyze-lean-replay` ends with 0 in all three cases; with an oracle that answers the gate finds nothing, with one that dies and with one that is not there it does. `drt` has no part in the row.
- Four hand mutants, all killed.
- The real step 90 on c03208212: ok, 407 declarations, 3 min 17 s.

**Rebase.** `--take`, then `--proof`: nothing is missing. One conflict, `finish` in `commands/verify.ts` with T-P6-441: both lines stay, a missing report of `drt` says NOT COMPARED WITH NODE, an old one STALE COMPARISON.

Tests on c03208212: report, lean-comparison, drt-nothing-compared, analyze-lean-replay, analyze, verify-project, step-record: 330 passed. Quick checks of the gate without `plan-state` are green.
To read: the last commit, and the conflict in `finish`.

### 2026-12-28T07:57Z · obj-O1-rev-262 · review → done, second part, c03208212
- Result: approved. The first three commits are those I approved, but for the merge in `finish` of `commands/verify.ts` and the change records; my repair 36b06b823 was read by obj-O7.
- `finish`: a missing or unreadable report of `drt` and a stale one are two cases that exclude each other, and the message of T-P6-441 is unchanged.
- Step 90: the counts are those `analyze` writes for each replayed row, so an oracle that is not there or dies on one counterexample fails the step, also when others were compared. A document of another form counts as nothing compared.
- `harness`: accepted. The order did not name it, and today it changes nothing: `analyze` on the corpus has one counterexample (agreed), so a `harness` there means that nothing was compared, and the step fails; the intended refutation asks for the agreement of Lean as well. With a second counterexample in the corpus a `harness` on one of them would pass step 90 without a word, since the step does not print what `analyze` said. It is a fault of ts-lean like a translator that throws, so it should fail then: told to the coordinator, no reason to wait.
- Tests, by the reviewer on c03208212: report and verify-project, 56 passed; `analyze` on the corpus, 191 functions. By the author, not repeated: the other files, the real step 90, and the hand mutants.

### 2026-12-28T08:06Z · obj-O1-rev-262 · done, with one commit more: ba87f878b
- Result: approved, by reading. An answer of Lean that cannot be judged fails step 90 on its own, also beside a comparison that worked, on the coordinator's order. This replaces what the entry above says of `harness`.
- The row runs the real `analyze` with an oracle that answers one request and refuses the next, so the count comes from the report itself; `analyze` still ends with 0. The specification and the change record say the same.
- Not run by the reviewer on this commit: the author's tests (206 passed) and the real step 90, which the gate runs. The corpus had no such answer when I ran `analyze` on c03208212.

### 2026-12-28T11:56Z · obj-O7-rev-421 · done, landed as 987b2fbe8 with T-P6-292 and T-P6-486
- The gate was green on tree 27fe86ade (18 checks). The merge names the first landing of this task: `--without dfad138ab`.
- Why: lines of dfad138ab are gone, and T-P6-462 rewrote each of them on main before this branch was made (d00614aff, 3780b851f, 10818507f, 592084b24, ae2e33074, and 2e3ae83db for the recording under its new name). Compared line by line for its ten files: no line that main still had is taken away by this landing.
