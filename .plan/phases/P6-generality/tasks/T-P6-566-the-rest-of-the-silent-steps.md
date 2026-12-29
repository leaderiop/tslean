---
id: T-P6-566
title: "The last three steps that are green on nothing, a reason beside each untested script, and the scripts that go"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-29T06:20Z
size: S
priority: normal
depends_on: [T-P6-557]
human_gate: null
touches:
  - "scripts/gen-loop-examples.mjs"
  - "scripts/lean-scenarios.mjs"
  - "scripts/check-lean-seam.mjs"
  - "scripts/affected-tests.mjs"
  - "scripts/check-steps/77-regeneration.mjs"
  - "scripts/check-regeneration.mjs"
  - "scripts/pilot-evidence-pack.mjs"
  - "scripts/qadi-e043-subcensus.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/affected-tests.test.ts"
  - "tests/check-steps-empty.test.ts"
  - "tests/check-steps-fail.test.ts"
  - "tests/script-types.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/changes/**"
  - ".reports/pilot/EVIDENCE.md"
  - ".reports/pilot/E043-SUBCENSUS.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-566
---

# T-P6-566 — The rest of the silent steps

> **Filed 2026-12-28T20:22Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O9. The second part of T-P6-557, whose table holds the decision for each script; it is a task of its own so that the first part can land.

## Goal
No check-step is green when it looked at nothing, a new script without a test and without a reason is named by a test, and the scripts that nobody needs are gone.

## Why
- Step 81 says "0 scenario(s) equal" and step 82 "0 source files", both green. Step 53 takes an empty committed file for a good one (step 52 should then fail).
- T-P6-555, 473, 472 and 515 hold the files of these three, so they could not be part of T-P6-557.
- Step 77 starts `check-regeneration.mjs`, which starts `gen-corpus-lean.mjs --check`. Step 74 has done just that.

## Instructions
1. **Steps 53, 81 and 82** are red when there is nothing to look at, each with a row in `tests/check-steps-empty.test.ts`. Not before the tasks named above have given up their files.
2. **The types.** A test says that each `scripts/*.d.mts` names only what its script exports (`drt-mutation`, `check-assumptions`).
3. **The reasons.** The decisions of T-P6-557 that say "nothing" stand in one list, which `affected-tests.mjs` prints beside "NO TEST NAMES IT".
4. **The removals**, decided by the coordinator on 2026-12-28:
   - Step 77 and `check-regeneration.mjs` go. First show once that a planted fault that 77 catches makes 74 red, and write it into the handoff. Rows 28 and 31 of the merge gate then name step 74, with a line that says why it is one check. PROTOCOL changes only in a plan commit, with `tests/check-plan.test.ts` before and after.
   - `pilot-evidence-pack.mjs` and `qadi-e043-subcensus.mjs` go if no document tells a reader to run them. What they wrote stays, with the commit that held the script; `.reports/pilot/EVIDENCE.md` has the command itself. Look at who else reads `.reports/pilot/mutation-demo.json`.
   - `g3-pack.mjs` stays until P7. That is noted where P7 lists what goes.

## Acceptance criteria
- [x] A row for each of steps 53, 81 and 82, red before
- [x] A new script with no test and no reason is named by a test (moved here from T-P6-557)
- [x] The test of the types is red on a name that the script does not export
- [x] The planted fault that makes step 77 red makes step 74 red, with both outputs in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T06:45Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-566-empty-steps`, 789a872e2 and 96f19b01e on 7fed8cbc7. (1) Step 53: an empty or missing emitted file is stale (`staleText`). Step 81: red without a recording, and for a recording with no call. Step 82: red without a source file. (2) `tests/script-types.test.ts`: every `.d.mts` in scripts/ and tests/ names only what its script exports; today all do. (3) `whyNoTest` in `scripts/lib/gate-rules.mjs` holds the reasons, `affected-tests.mjs` prints them, and a test names a script with neither test nor reason and a reason that is left over. `gen-lookalikes.mjs` and `random-unions.mjs` came after T-P6-557's table and have a reason now. (4) Step 77, `check-regeneration.mjs`, `pilot-evidence-pack.mjs` and `qadi-e043-subcensus.mjs` are gone. Rows 28 and 31, INV-EL-017 and the traceability name step 74.
- Acceptance: rows in `tests/check-steps-empty.test.ts`, each red with the check taken out. The planted fault: a line `-- by hand` at the end of `lean/TsLeanCorpus/Apps/ClassServicePort.lean`: steps 74 and 77 both exit 1, their outputs are the same bytes: `gen-corpus-lean --check: 1 problem(s):` / `stale corpus file: lean/TsLeanCorpus/Apps/ClassServicePort.lean (regenerate)`. `pnpm check` is left to the sentinel (§9.2).
- Tree: clean
- Baseline-only: none
- Probes: nine mistakes, each red: an empty file is fine; a missing one is fine; no recording is fine; no call is fine; no source file is fine; a reason lost; a reason too many; the reason not printed; a name in `drt-mutation.d.mts` that the script does not export. A new `scripts/new-thing.mjs` is named.
- Regenerated artifacts: none
- Flakes: none
- Evidence: the 24 test files that `affected-tests.mjs` asks for: 796 of 797, the one a blocking call of my new test, repaired in 96f19b01e and that file with three others 68 of 68. The three real steps: 12 scenarios equal, 3,709 source files, loop examples 0. `check-registries`, `check-links`, `check-ccr`, `check-dod-table` 0; types clean.
- Deviations: PROTOCOL, KPI-GATES and the note for `g3-pack.mjs` (T-P7-03) are in 590acab1a on main; `check-plan.test.ts` 269 of 269 before and after. Nobody but `check-mutation-demo-copy.mjs`, which reads the copy it makes itself, and the two evidence documents names `mutation-demo.json`; it stays.
- Open: the test of the types compares names, not types.
- Next: review

### 2026-12-29T09:58Z · obj-O7-rev-421 · review → done
- Verdict: done at 96f19b01e. Tried on a merge with `main` f025a1e00, not on the branch alone.
- **Step 77:** its script started the command of step 74 and nothing else. I planted four faults (an edited file, a missing source map, an orphan, an edited root): 74 and the old script are red with the same lines each time. Neither was kept by content, and the gate runs 74 wherever it ran 77.
- **`pilot-evidence-pack.mjs`:** what it looked at is looked at elsewhere. Its 33 proofs: `run-check.mjs` checks each pair of fixture and proof, five by name and 28 that it finds itself (compared by name; all 33 are PROVEN today). The nine differential tests are in the suite, the mutation demonstration is step 87, the last leg is `pnpm check`.
- **`qadi-e043-subcensus.mjs`** only counted refusals of the old front end by kind; it could not be red about the code. Both commits named in the reports hold the last version of their script.
- **The empty steps:** step 53 is red on an emptied `EmittedLoops.lean`. The rows of 81 and 82 read, and both real checkers run: 81 with one scenario equal, 82 over 3,728 source files.
- **The reasons and the types:** red for a new script, a reason too many, and an invented name in `check-assumptions.d.mts`.
- **Known limits, no reason to wait:** (a) a test counts as naming a script when the base name stands anywhere in its code, so a new `scripts/run.mjs`, `check.mjs` or `main.mjs` asks for no reason; that is how `testsThatName` works, and no script of today is hidden by it. (b) The row reads `mjs`, `mts`, `ts`, `sh` and `py`, so no `.c`. (c) The test of the types sees no `enum`, no `abstract class`, no default export, and of `const a, b` only the first; no such line stands in the three files.
- **Left over:** `scripts/check-plan.mjs` lines 61 and 62 still say "check-steps 74, 77", and `.tasks/TRACKER.md` prints it. The file is not in `touches`, and T-P6-584 holds it. It is a wrong pointer, no hole in a check.
- **Run on the merge:** 8 test files, 371 of 371, and 16, 588 of 588 (some are in both); types of `packages/` clean; `check-registries`, `check-links`, `check-ccr` 0. Not run: the gate, all twelve scenarios, `pnpm check`.
