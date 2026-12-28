---
id: T-P6-480
title: "The gate knows no rule for the goldens and other data files, so one changed golden asks for every check"
phase: P6
lane: process
status: done
owner: obj-O1-rev-262
claimed_at: 2026-12-28T07:14Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-gate-readers.mjs"
  - "scripts/run-check.mjs"
  - "scripts/hand-mutants.mjs"
  - "tests/gate.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/long-run-options.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-480 — A changed data file asks for the checks that read it

> **Filed 2026-12-28T07:14Z under PROTOCOL §16** by obj-O1-rev-262, on the coordinator's order, a slice of O3. Found by a1633c41cdf09db76 in the landing of T-P6-429.

## Goal
A change of a data file asks for the checks whose tests and steps read it, and no red test hides behind that rule.

## Why
`scripts/gate.mjs` asks for every check when a path has no rule. No rule knows `fixtures/golden/tsir/`: the landing of T-P6-429 took 64 minutes and 344 minutes of processor time for two goldens and one part of the translator. Of the 251 landings of the last eight days the table of today would have asked for everything at 14: 11 times because of a golden (10 alone, 1 with other files), 3 times because of `vitest.config.ts`, which has no rule on purpose.

## Instructions
1. List the tracked data files that have no rule, from the table and `git ls-files`.
2. A rule for each kind that says which checks read it: from the records of what each test file reads, and from the scripts for the steps. What stays unknown still asks for everything.
3. A guard that is red when a recorded test reads a data file and the rule does not choose it.
4. The last ten landings: checks and processor time before and after.
5. (Added 2026-12-28 by the coordinator: `run-check.mjs --list` ran the whole check of `main` for six minutes.) Each script that can start a long run ends at an argument it does not know; `run-check.mjs --list` prints the steps.

## Acceptance criteria
- [x] Rows: a golden asks for what reads it; a file of an unknown kind asks for everything
- [x] The guard is red for a reader the rule leaves out, and says when it could not compare
- [x] The checks and the processor time of the last ten landings, before and after
- [x] Rows: an unknown argument ends run-check, gate, gate-together, heavy, hand-mutants, drt-mutation and record-tsir with exit 2 and starts nothing; `run-check.mjs --list` names every step
- [x] Row: each step of the full check has a check in the gate, or a reason why only the full check runs it (coordinator, 2026-12-28)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T07:49Z · obj-O1-rev-262 · claimed → claimed (built, for review by af5dd0310fcfda82d)
- Did: `DATA_READERS` and `DOCUMENT_READERS` in `scripts/lib/gate-rules.mjs` name the test files that read each kind of data file, and the checks `data-readers` and `document-readers` run them; the goldens and the corpus are also asked of the check-steps that read them. `scripts/check-gate-readers.mjs` compares the table with the records of what each test read; the full check runs it after its tests, and the gate when the table or a test changes. `run-check.mjs` refuses an unknown argument and has `--list`; `hand-mutants.mjs` prints its usage in place of a stack.
- Without a rule on purpose, so they ask for everything: `fixtures/apps/`, `fixtures/worlds/`, `fixtures/negative/`, `fixtures/assumptions/`, `fixtures/tsconfig.json`, `fixtures/type-baseline.json`, `src/`, `patches/`, `tools/`, the lock file, the package, compiler and Lean settings, `vitest.config.ts` beyond its rows, and each kind nobody has looked at.
- Landings, checks and processor minutes before → after: be0e1fce1 25→28, 185→186; a8006a580 24→27, 108→111; 8f01e44b3 8→9, 21→22; e3a78a830 20→22, 76→77; 61dabb4b3 8→9, 21→22; 84b18337e 22→25, 168→169; 699062c6b 30→24, 201→151; e2a0490ad 17→19, 159→161; 5f41d5873 20→22, 76→77; 46c87ea9b 30→24, 201→168; fcb5325dd 15→18, 39→40. The minutes are an estimate: the median processor time of each check in the past gates of this machine, and for the readers their recorded time alone. Only the two landings with goldens get cheaper; the others pay about a minute for readers that no rule chose before.
- Of 253 landings in eight days 4 still ask for everything: 3 for `vitest.config.ts`, 1 for a file `goal.txt` in the root.
- Found on the way: the DRT records under `.reports/tsl/drt/` were read by `verify`, `drt-gate` and others, and a change of them asked for none of these. And the guard named `operations.test.ts` and `model-stops.test.ts`, which had landed the same morning.
- Limits: the guard knows what a recorded run read, so a test without a record is not compared (4 of 981 now). In the gate it takes the newest record of the same test text, from any tree, which can be older than the code: a reader that a change of the code brings is seen after the test has run, at the latest by the full check. Check-steps have no record: their inputs were traced once by hand. `packages/*/test/` and the sources have rules of folders and are not compared.
- Tracker check: built on `main` meanwhile by T-P6-453 in `with-main-lock.mjs`; mine is dropped.
- Next: the review; then a gate.

### 2026-12-28T08:07Z · obj-O1-rev-262 · the two findings of the review by af5dd0310fcfda82d, repaired
- The `script:` steps of the full check are in the table (`SCRIPT_STEPS`): the checks `script-steps` (contracts, source maps, document of the IR) and `script-steps-lean` (first reports, dashboard of the first corpus). They run for what each script reads, for the script itself, and for a path without a rule. Both planted faults of the review are red now: a contract without `verifiedSide`, a space in a source map. A row compares the table with `run-check.mjs --list`.
- A find of the guard fails only when its record fits this tree, or was made at a commit whose code, among what the test looked at, is the same. Any other is printed as NOT JUDGED with its worktree and commit. In the gate 853 of 971 records speak for this tree; the others are left to the full check.
- Tests: gate-readers 19; gate, gate-together, gate-together-made, gates-on-the-repository and long-run-options 207; the types are clean.
- Not in this task: the `check:` steps (proof/Proof against the first extractor) are in no row either, found by the reviewer.

### 2026-12-28T08:13Z · obj-O1-rev-262 · claimed → review, the older steps and the class, on the coordinator's order
- The check `first-proofs` runs the 46 `check:` steps, the two `contract:` steps and `lake-build:EffectLean` when `proof/Proof/` or `lean/EffectLean` changes, and for a path without a rule. They take 37 s together. A false theorem planted in `proof/Proof/PaymentPort.lean` is red.
- `run-check.mjs --step` takes the older steps too, by the names of `--list`; `check:` alone means all of them. The full run and the list take them from one table: `--list` had left out `static:spec-changes`.
- The class: a test goes through every step of the full check and is red for one that no check of the gate runs and that has no line in `ONLY_IN_THE_FULL_CHECK`. Two have one: 68-test-time-budget and 87-mutation-demo-copy. Another row asks the same of each test file of the profile.
- Limit: these rows say that a check runs the step when a path has no rule. Whether its `when` names all that the step reads is compared only for the check-steps that declare their inputs.
- Tests: 433 in the ten files about the gate and `run-check.mjs`, before the last rebase, which changed no file of this task; types clean.

### 2026-12-28T08:15Z · obj-O3-375 · review → done
- Did: independent review of 2118a22ba to 133b6cef2, in three rounds; the last commit read whole.
- Acceptance, by the reviewer on 133b6cef2: `tests/gate-readers.test.ts` 22 passed; `check-gate-readers.mjs --any` ok, 975 of 981 files compared; `run-check.mjs --step contract: check:` ran 48 steps, all ok. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 7c441f220d78e0e13d191d51af868f99e51d73ed; base c39113e99.
- Baseline-only: no
- Probes:
  - Is every step of main's full check still run, in the same order? Both versions of `run-check.mjs` run to the end with the four functions that start a step replaced by a print: the same 101 lines in the same order, the heavy phase among them, and `gate-readers` after them. `--list` prints the names of that run.
  - A step nobody knows (`check:none`, `nothing:`) and an option end with exit 2.
  - `fixtures/apps/`, `src/cli.ts`, `lakefile.toml` and `lean-toolchain` ask for everything; `proof/Proof/` and `lean/EffectLean/` ask for `first-proofs`.
- Regenerated artifacts: none
- Flakes: none
- Deviations: the false theorem in `PaymentPort.lean` and the 433 tests are the author's runs, not repeated.
- Open: the limits the author names: a file without a record is not compared, and whether `when` names all a step reads.
- Next: the gate, with T-P6-477 and T-P6-482 after landing 3.
