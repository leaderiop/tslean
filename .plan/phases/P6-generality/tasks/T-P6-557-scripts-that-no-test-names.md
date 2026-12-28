---
id: T-P6-557
title: "Each script that no test names has a test, a guard, or a reason why it needs none"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T19:58Z
size: S
priority: normal
depends_on: [T-P6-551]
human_gate: null
touches:
  - "scripts/affected-tests.mjs"
  - "tests/affected-tests.test.ts"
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

## Instructions
1. For each file one of three answers. **Test:** its logic can be wrong and still end green. **Guard:** a small check that it is run, or that it fails on a planted fault. **Nothing:** say who sees a fault in it.
2. The check-steps can be answered as a group where they only start another script; one with logic of its own gets its own answer.
3. A script that nobody uses any more is proposed for removal here; it is not removed in this task.
4. Tests of a few lines are written here. Larger ones are filed, one task for all.
5. The reasons stand in one list that `affected-tests.mjs` prints beside "NO TEST NAMES IT", so the next author sees the decision.

## Acceptance criteria
- [ ] Each file of the list has its answer with a reason
- [ ] A new script with no test and no reason is named by a test
- [ ] Each new test is red on a planted fault
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
