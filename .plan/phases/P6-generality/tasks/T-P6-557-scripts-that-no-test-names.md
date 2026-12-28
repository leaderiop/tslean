---
id: T-P6-557
title: "Each script that no test names has a test, a guard, or a reason why it needs none"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-28T19:58Z
size: S
priority: normal
depends_on: [T-P6-551]
human_gate: null
touches:
  - "scripts/check-assumptions.d.mts"
  - "scripts/check-assumptions.mjs"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "scripts/check-determinism.mjs"
  - "scripts/check-front-hygiene.mjs"
  - "scripts/check-translate-imports.mjs"
  - "scripts/gen-lean-grids.mjs"
  - "tests/check-steps-empty.test.ts"
  - "tests/check-steps-fail.test.ts"
  - "tests/lean-files-are-built.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-557 — Scripts that no test names

> **Filed 2026-12-28T19:42Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O9. Found with the command of T-P6-551.

## Goal
For each script below somebody has decided and written down: it needs a test, a guard, or nothing, and why.

## Why
- `scripts/affected-tests.mjs` (T-P6-551) finds no test for 41 of 160 files in `scripts/`, at 32d0eef36. A change of one of them starts no test file by its name.
- That is not always a fault: a check-step is run by the full check itself.
- A checker that nothing tests can also be green because it looks at nothing. That is the case to look for first.

## The list
The search goes by names in the code. A script whose name a test puts together from pieces is on the list wrongly. The last column is from a search of the text; nobody has read these scripts for it.

| File | Lines | Where its name was found |
| --- | --- | --- |
| `scripts/build-tsgoparse.sh` | 15 | named in spec/README.md |
| `scripts/check-regeneration.mjs` | 24 | check-step 77 names it |
| `scripts/drt-mutation.d.mts` | 166 | types; a test names drt-mutation.mjs |
| `scripts/fetch-generality.sh` | 122 | named in THIRD_PARTY_NOTICES.md and .github/dependabot.yml |
| `scripts/g3-pack.mjs` | 194 | named in spec/README.md |
| `scripts/gen-lean-grids.mjs` | 147 | check-step 49 names it |
| `scripts/grids/array.mjs` | 942 | a grid of gen-lean-grids.mjs |
| `scripts/grids/collections.mjs` | 555 | a grid of gen-lean-grids.mjs |
| `scripts/grids/date-objects.mjs` | 195 | a grid of gen-lean-grids.mjs |
| `scripts/grids/date.mjs` | 240 | a grid of gen-lean-grids.mjs |
| `scripts/grids/num-boundary.mjs` | 182 | a grid of gen-lean-grids.mjs |
| `scripts/grids/num.mjs` | 883 | a grid of gen-lean-grids.mjs |
| `scripts/grids/relational.mjs` | 82 | a grid of gen-lean-grids.mjs |
| `scripts/grids/string.mjs` | 641 | a grid of gen-lean-grids.mjs |
| `scripts/pilot-evidence-pack.mjs` | 308 | found in no other file outside the plan |
| `scripts/qadi-e043-subcensus.mjs` | 188 | found in pilot-evidence-pack.mjs alone |

And 25 check-steps:

`11-dod-table.mjs`, `12-fixture-types.mjs`, `14-determinism.mjs`, `49-lean-grids.mjs`, `50-lake-tslean.mjs`, `51-lake-tslean-tests.mjs`, `52-lake-tslean-examples.mjs`, `53-loop-examples.mjs`, `60-typecheck-packages.mjs`, `70-front-hygiene.mjs`, `71-tsir-determinism.mjs`, `72-tsir-goldens.mjs`, `73-assumptions.mjs`, `74-corpus-lean.mjs`, `75-lake-corpus.mjs`, `76-lake-proofs.mjs`, `77-regeneration.mjs`, `78-lean-determinism.mjs`, `79-source-maps.mjs`, `80-lake-oracle.mjs`, `81-lean-scenarios.mjs`, `82-lean-seam.mjs`, `84-translate-imports.mjs`, `85-extract-callers.mjs`, `90-report-claims.mjs`

`scripts/gen-lookalikes.mjs` comes with T-P6-473 and has no reader either.

## Decisions
Made by obj-O2, 2026-12-28, after reading each file. "Empty" is what happens when the checker finds nothing to look at.

### The 25 check-steps
All 25 only start something else and pass its exit code on (52 also searches the examples for `mvcgen`, 80 asks the oracle one question). **Test, one for all:** `tests/check-steps-fail.test.ts` holds for each step what it starts, with the arguments, and is red when a step stays green although one of its calls failed or was killed, or when `--check` is lost. So the steps are named by a test. What they start:

| Step | Checker | Empty, before this task | Answer |
| --- | --- | --- | --- |
| 11 | check-dod-table | has its own test | nothing more |
| 12 | check-fixture-types | red: tsc refuses a project without files | nothing more |
| 14 | check-determinism | **green**, "0 fixtures passed" | fixed, test |
| 49 | gen-lean-grids | red; but **green** for a grid whose generator is gone | fixed, test |
| 50 | Lake, module count | red: the count is compared with a fixed number | the shared test |
| 51, 52, 75, 76 | Lake, check-lean-axioms | red: no sources; but **green** for a Lean file that nothing imports, which is never built. There is none today | guard: `tests/lean-files-are-built.test.ts` |
| 53 | gen-loop-examples | red; but **green** when the committed file is empty (step 52 then fails) | T-P6-566 |
| 60 | tsc | red: tsc refuses a project without files | the shared test |
| 70 | check-front-hygiene | **green**, "ok" without a number | fixed, test |
| 71 | check-determinism --tsir | **green**, "0 files passed". It compares two files today | fixed, test |
| 72, 74 | gen-tsir-goldens, gen-corpus-lean | red: each committed file is an orphan | nothing more |
| 73 | check-assumptions | **green**: a module whose source is not found counted as one without a trust point. All 53 are found today | fixed, test |
| 77 | check-regeneration | as 74 | proposed for removal, below |
| 78 | check-determinism --lean | red; tests its own comparison | nothing more |
| 79 | check-corpus-sourcemaps | red while maps are left; **green**, "0 modules", when the goldens are gone too (found by the reviewer; step 74 is red there) | fixed, test |
| 80 | Lake, check-lean-axioms, one request | red | the shared test |
| 81 | lean-scenarios | **green**, "0 scenario(s) equal" | T-P6-566 |
| 82 | check-lean-seam | **green**, "0 source files" | T-P6-566 |
| 84 | check-translate-imports | **green**, "0 source files" | fixed, test |
| 85 | check-extract-callers | red: each entry of its list is stale | nothing more |
| 90 | check-report-claims | red: wants the intended refutation and a compared counterexample | nothing more |

None of them is unable to become red.

### The other 16
| File | Answer | Reason |
| --- | --- | --- |
| `gen-lean-grids.mjs` | test | above |
| `check-regeneration.mjs` | removal proposed | it starts `gen-corpus-lean.mjs --check` and nothing else, which step 74 has just done. Steps 74 and 77 and rows 28 and 31 of the merge gate are one check. It costs about a second |
| the eight grids | nothing | a wrong or lost line changes a committed file (step 49), and Lean checks each `#guard` (step 51). A grid without guards is an error |
| `drt-mutation.d.mts` | guard, T-P6-566 | nothing compares the types with what `drt-mutation.mjs` exports; the same for `check-assumptions.d.mts` |
| `build-tsgoparse.sh` | nothing | run by hand, for the old front end; goes with it in P7 |
| `fetch-generality.sh` | nothing | run by hand with the network; a wrong checksum stops it |
| `g3-pack.mjs` | removal proposed, P7 | wrote the evidence of a gate that is closed |
| `pilot-evidence-pack.mjs` | removal proposed | no other file uses it |
| `qadi-e043-subcensus.mjs` | removal proposed, with the one above | only that one uses it |

The coordinator decided on the removals, 2026-12-28. **Step 77 with `check-regeneration.mjs`** goes, after it was shown once that the fault it catches makes step 74 red; rows 28 and 31 of the merge gate then name step 74, with a line why it is one check; PROTOCOL only in a plan commit. **`pilot-evidence-pack.mjs` and `qadi-e043-subcensus.mjs`** go if no document tells a reader to run them (`.reports/pilot/EVIDENCE.md` and `E043-SUBCENSUS.md` name them, as what wrote them); what they wrote stays, with the commit that held the script. **`g3-pack.mjs`** stays until P7. All in T-P6-566.

This task is slice 1: 14, 49, 70, 71, 73, 79, 84, the shared test and the guard for Lean files. Slice 2 is T-P6-566.

## Instructions
1. For each file one of three answers. **Test:** its logic can be wrong and still end green. **Guard:** a small check that it is run, or that it fails on a planted fault. **Nothing:** say who sees a fault in it.
2. The check-steps can be answered as a group where they only start another script; one with logic of its own gets its own answer.
3. A script that nobody uses any more is proposed for removal here; it is not removed in this task.
4. Tests of a few lines are written here. Larger ones are filed, one task for all.
5. The reasons stand in one list that `affected-tests.mjs` prints beside "NO TEST NAMES IT", so the next author sees the decision.

## Acceptance criteria
- [ ] Each file of the list has its answer with a reason
- [ ] Each new test is red on a planted fault
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

"A new script with no test and no reason is named by a test" is a criterion of T-P6-566 now, with instruction 5.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T20:07Z · obj-O2 · claimed → claimed (slice 1 is ready for review)
- Did: branch `tsl/T-P6-557-silent-check-steps`, 8d20e89d2, one commit on 6dc16fef9 (T-P6-558). check-determinism (with and without `--tsir`), check-assumptions, check-front-hygiene, check-translate-imports and gen-lean-grids are red when they looked at nothing. Three tests: tests/check-steps-fail (25 steps, each with each of its calls failing and killed), tests/check-steps-empty (a planted fault and an empty tree for the five), tests/lean-files-are-built.
- Acceptance: the decisions stand above. `node scripts/affected-tests.mjs --run` on this change → exit 0, 13 test files, 0 unexpected failures (three known rows of ../qadi); assumption-lint and front-hygiene tests green; tsc 0. On the repository: hygiene, translate-imports, assumptions, determinism --tsir, grids → 0
- Baseline-only: no
- Probes: each of the five checkers put back → its rows are red. Step 72 without `--check` and step 76 that swallows a killed audit → both red
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commit above; full check deferred (§9.2)
- Deviations: check-determinism.mjs loses a branch for `--tsir` that could never be reached and would have ended with 0.
- Open: step 14 itself was not run on the whole corpus, only on small fixtures. One test file that reaches these scripts only through another script is left to the gate.
- Next: slice 2, when T-P6-555, 473, 472 and 515 have given up their files.

### 2026-12-28T20:13Z · obj-O2 · claimed → claimed (slice 1, after the review)
- Did: a23725fad9c9aea9e approved the code of 8d20e89d2 and ran the checkers on emptied folders. Step 79 was green when the goldens and the maps are both gone: red now, with a row (a0fe65978). The branch stands on d70087ef3 (T-P6-558); the range-diff of the first commit is equal.
- Acceptance: check-steps-empty, lean-files-are-built, sourcemap → 34 passed before the rebase; tsc 0
- Probes: the old check-corpus-sourcemaps.mjs → its row is red
- Deviations: vitest.config.ts is not in the touches: PROTOCOL §5.1 leaves out a change of `SPAWNING_TESTS` alone.

### 2026-12-28T20:22Z · obj-O2 · claimed → review
- Did: T-P6-557 is slice 1 alone now; slice 2 is T-P6-566. The branch `tsl/T-P6-557-silent-check-steps`, 72224a208, stands on a815d12a2 (T-P6-558, `done`); range-diff equal to what a23725fad9c9aea9e approved at a0fe65978.
- Acceptance: criterion 1 is the table above; criterion 2: with the old scripts 7 of 34 rows are red (the reviewer's run), and the row of step 79 is red with its old script
- Next: a small gate with T-P6-558 after T-P6-551 has landed.

### 2026-12-28T20:22Z · obj-O1-a091 (a23725fad9c9aea9e) · review → done
- **Approved** at a0fe65978, in the second round (first round: 8d20e89d2); equal by range-diff to 72224a208.
- **First round, one finding**: step 79 ended with 0, "0 modules round-trip", when the goldens and the maps are both gone. Repaired, with a row.
- **Run by the reviewer on a copy whose folders were emptied one after the other** (fixtures/apps, then the goldens, then the generated Lean): 12 and 72 are red at once; 74 and 78 at the second step, since they read the goldens, 72 being red before; 79 as above. 85 does not read these folders. 90 was red, but no Lean was built in the copy, so this run does not show that the missing programs were the reason.
- **The tests**: the three files with `vitest-projects` and `affected-tests`, 51 of 51 on a0fe65978. With the old scripts 7 of 34 rows are red. Three faults of the reviewer were found: step 53 without `--check`, step 78 without its self-test, an import taken out of proof/TsLeanProofs.lean.
- **Read, not tried**: the reasons for the 16 files that are no check-steps.

### 2026-12-29 · obj-O2 · slice 1 landed
- In main be8d0de0d, all 33 checks of the joint gate green. One commit came after the review: `check-steps-empty.test.ts` and `check-steps-fail.test.ts` start their command with `runCommand`, since `blocking-calls-guard` (T-P6-483) refuses a call without a limit. a23725fad9c9aea9e read and approved it; 71 of 71 with the guard. Slice 2 is T-P6-566.
