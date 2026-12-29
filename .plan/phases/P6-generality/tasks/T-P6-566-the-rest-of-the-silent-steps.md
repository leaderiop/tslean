---
id: T-P6-566
title: "The last three steps that are green on nothing, a reason beside each untested script, and the scripts that go"
phase: P6
lane: process
status: claimed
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
- [ ] A row for each of steps 53, 81 and 82, red before
- [ ] A new script with no test and no reason is named by a test (moved here from T-P6-557)
- [ ] The test of the types is red on a name that the script does not export
- [ ] The planted fault that makes step 77 red makes step 74 red, with both outputs in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
