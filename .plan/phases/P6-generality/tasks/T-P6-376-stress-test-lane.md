---
id: T-P6-376
title: "Run the 11 stress-test files in a lane of their own"
phase: P6
lane: process
status: done
owner: wf198-impl-T-P6-376
claimed_at: 2026-12-26T18:11Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "vitest.config.ts"
  - "scripts/heavy.mjs"
  - "tests/vitest-projects.test.ts"
  - ".plan/PROTOCOL.md"
  - "scripts/lib/stress-lane.mjs"
  - "scripts/lib/suite-record.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/check-steps/README.md"
  - "tests/stress-lane.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/longest-first-order.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-376 — Run the 11 stress-test files in a lane of their own

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
The sweep, panic and scale tests run beside the others, as often as today, and nobody waits for them first.

## Why
11 files use 2,006 of 8,863 processor seconds of a full check.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. The full check of main keeps every one of them, unchanged. Only the package suite of the pre-merge gate splits in two parts with two results.
2. A reviewer may merge when the first part is green and the change touches nothing the stress tests aim at; the second part continues and its red result is handled like a red main (§9.2). Write the rule for which changes must wait for both.
3. First look whether a sweep repeats work: the same extraction made many times in one process is a finding of its own.

## Acceptance criteria
- [x] The same tests and the same number of cases run per full check
- [x] The time of the first part of the front suite before and after is in the handoff
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:48Z · wf198-impl-T-P6-376 · in-progress → review
- Did:
  - `scripts/lib/stress-lane.mjs` (new): the list of the 11 files, the argument of each part, and `waitsForStress`, the rule which changes wait for both parts. `vitest.config.ts`: these files are a project of their own, `stress`, with exactly the settings of `unit`. A run that names no project runs everything, so the full check is unchanged.
  - `scripts/heavy.mjs`: `--part first|stress` for the suites of the packages that have stress tests (refused for everything else), and `--parts [<base>]`, which applies the rule to the working tree (exit 0 first part, 3 both). `scripts/lib/suite-record.mjs`: each part has a record of its own; none answers for another or for the whole. `scripts/lib/check-slots.mjs`: a waiting stress part lets every other run pass for 15 min, then has its place by arrival; while a ticket of an older `heavy.mjs` waits, all go by arrival.
  - PROTOCOL §9.2 rule 3: the two parts, when the merge waits for both, what a red stress part means (a red `main`), and that a gate with one part only is not complete. `scripts/check-steps/README.md` follows.
- The 11 files: the study's list is not in the repository. They are the test files of `packages/` whose name says sweep, panic or scale, which are exactly 11; a new one must join (test (f) of `tests/vitest-projects.test.ts`).
- Acceptance:
  - Same tests, same number of cases: `npx vitest list --filesOnly` on `main` and on the branch differ only by `tests/stress-lane.test.ts`; the lists of `--project '!stress'` and `--project=stress` are disjoint and give the whole list. By cases, for `packages/front`: 10,474 tests in 242 files (first part) + 617 in 8 files (stress) = 11,091 in 250, the count of the whole suite recorded by T-P6-295 at 16:50Z on the same tests.
  - Time of the first part: **259 s** (`node scripts/heavy.mjs --kind suite --part first -- npx vitest run packages/front` → exit 0, record 9dfa79745e7eea88, 18:36Z to 18:40Z, before the rebase). Before: the whole suite, **592 s** in tsl-T-P6-348, started 41 s later, so on the same busy machine (252 files; it ran on alone after the first part ended); the whole suites recorded green earlier on 2026-12-26 between 11:00Z and 18:00Z took 412 to 1,082 s.
  - `npx vitest run` of the 15 affected files that the `ci` profile runs (check-plan, check-slots, heavy-queue, load-flakes, longest-first-order, run-check, run-check-known-failures, stress-lane, suite-record, test-time-budget, vitest-projects, …; the stress tests of translate and cli) → exit 0, 640 passed. After the rebase: check-plan, stress-lane, vitest-projects, longest-first-order → exit 0. `tests/check-plan.test.ts` was green before the PROTOCOL edit too (255).
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-376` → exit 0. 16 static check-steps of §9.2 rule 3 with `TSL_PARTIAL_OK=1` → exit 0 (60 was run as `typecheck:packages`).
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- The rule, replayed on the 127 tasks that changed `packages/front/src` in 14 days: 99 wait for both, **28 (22 %) merge on the first part**. 38 of the 127 had to edit a stress test of the front end; judged by their source changes alone, all 38 wait. A first version by the import graph let 5 of 127 pass, a version without refusals and the ownership analyses let 55 pass and missed 5 of the 38. So most front-end changes still wait for both; what they gain is that the two parts run side by side.
- Limit of the rule: it reads lines. A change that makes a pass recursive or quadratic, or that only alters which declarations reach a read, can pass as "first part". The stress part still runs for it, and its red result is a red `main`; PROTOCOL says so and tells a reviewer in doubt to wait.
- Instruction 3, repeated work: yes. The sweeps open a program again that the same worker had opened before, 1,317 times of about 1,560 extractions, 492 s of worker time, and trace 42 programs 86 times. Filed as T-P6-383.
- Mutations: 37 applied by hand, 37 killed on the final code (guards of `waitsForStress`, `changesOf`, `arrange`, `--part`, `--parts`, the project's settings). Two survived at first: a border of the fixture name (rows added) and a guard of `--part` that another guard repeats (removed).
- Baseline-only: yes. Regenerated artifacts: unchanged. Flakes: none.
- Deviations: one run of the first part of the front suite by the implementer, because the acceptance asks for its time; no whole suite.
- Open: T-P6-383.
- Next: the diff itself waits for both parts (`heavy.mjs --parts` → exit 3: `vitest.config.ts` and the lane changed). `stryker.config.vitest.mjs` (not in touches) still says "three-project" in a comment.
- Tree: 06d259a805e51def before this entry; base 105388eb7

### 2026-12-26T19:02Z · wf198-rev-T-P6-376 · review → in-progress (changes requested)
- Findings:
  - [x] **F1, `--parts` and `--part` say yes for packages the rule knows nothing about.** `waitsForStress` returns no reason for any source outside `packages/front/src` but `packages/tsir/src/flows.ts`. Reproduced: a new `packages/translate/src/zz-probe.ts` with one `throw new Error("ts-lean internal error: probe")`, the very thing `emission-throw-sweep.test.ts` sweeps, gives `FIRST PART: … none of them something the stress tests aim at. Merge when the first part is green`, exit 0; and `parse` accepts `--part first -- npx vitest run packages/translate` (and `packages/cli`). PROTOCOL says those suites stay whole, so the tool permits what the rule forbids, and fails open. Fix the cause: only the front suite has two parts. `--part` takes `packages/front` alone (also refused beside another package), `STRESS_PACKAGES` and its message follow, and the text of `--parts` names the front suite, so that exit 0 says nothing about another one. A test for each: `packages/translate`, `packages/cli` and `packages/front packages/translate` refused.
  - [x] **F2, a merge that needs both parts waits longer than today.** 100 of 130 front tasks exit 3. PROTOCOL tells the reviewer to start both parts and to ask `--parts` afterwards. While a full check is live (nearly always, the sentinel) one suite runs at a time, so the parts run one after the other, and the stress part then lets every later run pass for 15 min although a merge waits for it. Ask first: `--parts`, and at exit 3 run the suite whole, as before, or as two parts of which neither yields. The yielding is for a stress part nobody waits for (exit 0). State it in PROTOCOL §9.2 rule 3 and `scripts/check-steps/README.md`; if the queue gets a way to say it, test it.
- Re-run by the reviewer: `vitest list --filesOnly` (ci profile): 835 files = 824 (`!stress`) + 11 (`stress`), disjoint; against `main` only `tests/stress-lane.test.ts` is new. check-plan, check-slots, heavy-queue, longest-first-order, stress-lane, suite-record, vitest-projects → exit 0, 485 passed. `--touches-diff` 0, tracker diff empty. typecheck:packages 0, front hygiene 0, check-plan 0. `--parts` on this diff → exit 3.
- The rule for the front end, replayed independently (tasks grouped by commit subject since 2026-12-12): 130 tasks, 30 merge on the first part, 38 edited a front stress test, none of the 38 missed by its source changes alone. All 561 lines of `packages/front/src` that the panic sweep keys are caught by `FAULT_LINE`.
- Mutations: 36 applied, 24 killed at once, 12 survived. 11 are closed by rows the reviewer added, each shown to kill its mutant: `signatureShape(`, `typeFacts(`, `Refused`, `patches/`, `pnpm-workspace.yaml`, `test-time-budgets.json`, `check-profile.mjs` (tests/stress-lane.test.ts); the settings of git, a non-ASCII file name and a start in a subdirectory (tests/suite-record.test.ts); the group order when the spawning files have their own worker count (tests/heavy-queue.test.ts). The last, `stress: opts.stress === true` → `opts.stress`, is equivalent: `heavy.mjs` is the only caller with a kind and always passes a boolean.
- Not run: the suites of `packages/front` in two parts (queued, then cancelled by the reviewer before they started, because the fix changes the tree) and the rest of the pre-merge gate; the next review runs them, and checks the 259 s and the 10,474 + 617 tests there.
- Deviations 1 to 5 of the implementer: accepted. The comment in `stryker.config.vitest.mjs` may be left.
- Baseline-only: not applicable (no full check). Next: implementer fixes F1 and F2.

### 2026-12-26T19:11Z · wf198-impl-T-P6-376 · in-progress → review
- Did:
  - **F1:** only the suite of `packages/front` has two parts. `STRESS_PACKAGES` is gone; `SPLIT_PACKAGE` (`scripts/lib/stress-lane.mjs`) replaces it, and `isPackageSuite` accepts the argument of a part for that package alone. So `--part` refuses every other suite, also beside the front one, and a hand-typed `packages/translate --project=stress` leaves no record either. `--parts` answers `FRONT SUITE, FIRST PART` or `FRONT SUITE, WHOLE`, and the first says that it says nothing about another package, whose suite runs whole. A change of `packages/translate` alone still exits 0: the answer is about the front suite only.
  - **F2:** PROTOCOL §9.2 rule 3 asks `--parts` first, before the suite starts. Exit 3: the suite runs whole, as one run in its place by arrival, exactly as before this task. Exit 0: both parts start, and only then does a stress part yield, for which no merge waits. `scripts/check-steps/README.md`, the header of `heavy.mjs` and its answer at exit 3 say the same. The queue has no new flag: with the whole suite at exit 3 nothing needs one.
- Acceptance:
  - `npx vitest run tests/suite-record.test.ts tests/stress-lane.test.ts tests/heavy-queue.test.ts tests/check-slots.test.ts tests/vitest-projects.test.ts tests/longest-first-order.test.ts tests/check-plan.test.ts` → exit 0, 495 passed. New rows: `packages/translate`, `packages/cli`, `packages/front packages/translate`, the other order and `packages/front-end` refused, for both parts; `packages/front/` accepted; the answer for a change of another package; `isPackageSuite` with a part.
  - By hand: `--part first` for `packages/translate`, `packages/cli` and `packages/front packages/translate` → exit 2; `--parts` on this diff → exit 3, `FRONT SUITE, WHOLE`.
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-376` → exit 0. 16 static check-steps of §9.2 rule 3 with `TSL_PARTIAL_OK=1` → exit 0 (60 was run as `typecheck:packages`). The guard tests → exit 0, 267 passed.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Mutations: 14 applied by hand, 14 killed. By `tests/suite-record.test.ts` "--part is refused where it could leave tests out unseen": the length, the package and the slash of a part in `isPackageSuite`; the kind, the name and the suite in the guard of `--part`. By "the whole of one or more packages": `npx`, `vitest`, `run`, no package. By "each part of a suite has a record": another `SPLIT_PACKAGE`. By the `--parts` rows: always exit 0; the sentence about other packages; the advice to run whole.
- Baseline-only: yes. Regenerated artifacts: unchanged. Flakes: none.
- Deviations: the wording of the `--parts` answers changed (`FIRST PART` and `BOTH PARTS` before). Not rebased; the time of the first part was not measured again, the content of the parts is unchanged.
- Open: T-P6-383. Next: the reviewer runs the front suite whole for this diff (exit 3); the counts of the parts (10,474 + 617) need one run of each part if they are to be checked.

### 2026-12-26T20:23Z · wf198-rev-T-P6-376 · review → done (approved, merge first: §9.2)
- F1 closed: `--part first` and `--part stress` for `packages/translate`, `packages/cli`, `packages/front packages/translate`, `packages/front ./packages/front`, `packages/frontx`, `packages/front//` → exit 2 each. The answer of `--parts` names the front suite only. F2 closed: PROTOCOL §9.2 rule 3, `scripts/check-steps/README.md` and exit 3 of `--parts` say: ask first, run whole at exit 3.
- Mutations: 25 applied, 22 killed at once. Two survivors closed by a new row of `tests/suite-record.test.ts` ("the base is main when none is named, and a second one is refused"), which kills both: the default base `main` → `HEAD` (a committed change would have passed as "first part") and `argv.length <= 2` → `<= 9`. The third, `rest.at(-1)` → `rest.includes` in `isPackageSuite`, is equivalent: the other of the two arguments must be `packages/front`.
- Added at the rebase onto T-P6-326: its two files `comments-and-checker-panic.test.ts` have the name of a panic test, so test (f) of `tests/vitest-projects.test.ts` was red, as meant. They sweep nothing and take 4 s together, so they stay in the first part, by name in that test. Shown red: a new unlisted file, a stress test taken off its list, a file in both lists.
- Same tests: `vitest list --filesOnly` (ci profile), before the last rebase: 839 files = 828 (`!stress`) + 11 (`stress`), disjoint; against `main` only `tests/stress-lane.test.ts` is new. The settings of `stress` equal those of `unit` (test (f)). The 259 s and the split 10,474 + 617 were not measured again: one whole run was the gate.
- Pre-merge gate, on 384e176a3: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` (whole, `--parts` → exit 3) → exit 0, 11,496 passed, 254 files, 555 s, record ad13e10855ee09bb; 17 static steps → exit 3 (their pass); guards → exit 0, 267; the lane tests, check-plan, load-flakes, run-check and the list of the wave → exit 0, 866; `--touches-diff` 0; tracker diff empty.
- `main` then moved (T-P6-326: front, translate). No source of a package is in this diff, so run again on the final tree: the lane tests, vitest-projects, check-plan, the guards, the static steps, and the changed test files of T-P6-326. The front suite was not repeated.
- `pnpm check` exits 0: deferred to the sentinel (§9.2). Baseline-only: yes. Regenerated artifacts: none listed. DRT mutation: not applicable.
- Deviations accepted: the wording of the answers; no measurement again; a branch not rebased by the implementer.
