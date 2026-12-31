---
id: T-P6-514
title: "the report says that the program is taken to run in Node"
phase: P6
lane: evidence
status: done
owner: obj-O5
claimed_at: 2026-12-30
size: S
priority: normal
depends_on: [T-P6-490]
human_gate: null
touches:
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/test/*realm*.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-*.md"
  - "packages/front/test/date-local-time.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/mutation-ownership-params-realm.test.ts"
  - "packages/tsir/test/form-migration.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/translate/test/recorded/**"
  - "features/step-definitions/ExtractSteps.ts"
  - "features/ts_lean_extract.feature"
  - "spec/components/013-tsl-report.md"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/invariants.md"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/census/qadi-e2e.json"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-689
---

# T-P6-514 — The report names the environment

> **Filed 2026-12-28T13:39Z under PROTOCOL §16** by obj-O5 for O9, on the coordinator's order, from T-P6-490.

## Goal
A reader of the report sees that its results are about the program as Node runs it.

## Why
T-P6-490 finds the writes to built-in objects that the source shows, the global object under its names among them. It knows the names that Node gives (`globalThis`, `global`) and `window` and `self`. In a browser the global object has more (`document.defaultView`, `top`, `parent`, `frames`), and `(top as any).Math.abs = f` would change `Math.abs` unseen. T-P6-490 states in EL-COMP-007 §10 that the program runs in Node. The results rest on it, so the report has to say it too, and today no entry of it does.

## Instructions
1. The assumptions about the realm (`packages/front/src/ownership/realm.ts`, EL-COMP-007 §10) get the entry "the program runs in Node", once for a program and not for each function.
2. The text of the assumptions stands in every recording. This lands **together with the next change that makes all recordings again**, so that it costs no regeneration of its own. Look for that change first; if there is none, leave this task waiting.
3. **The change (coordinator, 2026-12-30):** it lands with T-P6-659, in the round of the next schema version: with T-P6-680 A or 683 B, if one of them brings it, otherwise behind T-P6-456 as the last change of the recordings. The recordings are made once for all of them. The code is prepared before, without the recordings.

## Acceptance criteria
- [x] A test holds that the assumptions of a program and the report name Node
- [x] The handoff names the change whose regeneration it shares
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T04:04Z · obj-O5 · claimed → claimed (the code is written; the recordings are open)
- Did: the tenth realm assumption, `a:realm.10`, "the program runs in Node" (`realm.ts`), and the texts of EL-COMP-007 §10, EL-COMP-013, BEH-EL-016 and INV-EL-015 (CCR-EL-689). The table of the report (`assumption-families.ts`) knew the numbers 1 to 9 only, so the report wrote `a:realm.10@src/a.ts`, as if the entry were of one place; it knows 10 now. That table came onto main after the first version of this commit, and the join with it showed the fault.
- Acceptance, on c6cd64a52: `npx vitest run` of `assumption-texts`, `reliance-id-collision` and `report` in packages/cli/test, 124 passed. A row of the first shows a program for which the assumption is false: a write through `top`, which is the global object only in a browser. The gate's parts static-steps, guards, source-readers, source-rows, test-lists and documents exit 0. The tests of packages/front that this task changed passed on 7dda7d241, the commit before.
- Red until the recordings are made again: the two rows of packages/tsir/test on the version in the manifest of the goldens. They come from T-P6-659, which lies below.
- Regenerated artifacts: one new recording, for the new row. The goldens, all other recordings, the verify report and its digest are not made again yet.
- Probes: none by hand.
- Shares its regeneration with: T-P6-659 (`tsir/0.21`).
- Next: onto the last head of T-P6-659, then the recordings of both at once; then the review.

### 2026-12-31T04:57Z · obj-O5 · claimed → claimed (goldens, recordings, DRT pin, verify report, with T-P6-659)
- On 7e6215b36, a judged head of T-P6-762 that was not the last one. The branch moves again.
- Goldens: one new entry `a:realm.10` in each of the 53 modules, and `tsir/0.21` in the manifest (T-P6-659). The corpus Lean text is identical, 161 files.
- Recordings: 559 written, one of them for the changed fixture `accessor.ts`. In the other 558, besides the content hash: `a:realm.10` once in each of 1064 modules, the version, and `noConstruction` on 20 records in 6 programs.
- DRT pin: 53 hashes and no count; new are the counter `fields-filled` and the sentence about filled objects (T-P6-659). With it `drt --profile pr` passes: 229 functions, 44407 cases, no divergence.
- Verify report and digest (R3): verdict pass. In the claims part `a:realm.10` is new and one step's text says `tsir/0.21`; without `a:realm.10` all theorems are as before.
- The six shares of throw-free are green. Share 1 was red first: the list lacked three functions of the fixture of T-P6-659 that no object is made for.
- Open, on the last head: `record-tsir.mjs --check`, the static parts and the wide run.

### 2026-12-31T05:55Z · obj-O5 · claimed → review (the generated files on the last base)
- On the join of T-P6-762 (7e63f0287) and T-P6-764 with T-P6-747, T-P6-267 and T-P6-304 (db3262f52), without a conflict in the code; the commits of the code are the same in the range-diff.
- Made again there: all recordings (three that main had gained in between moved: the version and `a:realm.10`, no other change), the digest (`a:realm.10`, the size and the hash of the report), `qadi-e2e.json` (the version in one text). The goldens, the corpus Lean, the DRT pin and the verify report came out as they were.
- `drt --profile pr` passes (229 functions, 44407 cases) and `verify --gate` has the verdict pass.
- Open: the static parts on this head, and the wide run, which is the landing gate of this task and T-P6-659 together.

### 2026-12-31T06:47Z · obj-O1-rev-262 · review → done
- **Approved:** 04d6f1629, on top of T-P6-659 (b42fd02a6), whose regeneration it shares.
- **Kind of change:** wide (PROTOCOL §9.2): every module gets a tenth assumption, `a:realm.10`. The wide run is one hold for T-P6-659 and T-P6-514 together: green, 29 checks, no red, on 7f540d438, which is this branch on main 45b3246a9 (all 21 commits equal in the range-diff). Whole suites there, files run / reused: front 366 / 5, tsir 41 / 21, drt 51 / 0, translate 427 / 3, cli 104 / 7, script-tests 63 / 0, features 15 / 0. Also `drt-pr`, `qadi-e2e`, the six shares of throw-free and `record-tsir --check` (580 recordings). `lean-build` is kept from before. The gate does not ask for `smt` when `packages/tsir` changes, so I ran it on 7f540d438: 23 files, 427 tests, green.
- **Read:** the assumption, its line in the table of the report, and the row with a program for which it is false.
- **Generated files, by me:** each of the 53 golden modules has the same twelve new lines, and the manifest has `tsir/0.21`. In the recordings no version but `tsir/0.21` is left. The digest and the census changed only in what the assumption and the version bring.
- **By the author:** `record-tsir --check` green for 580 recordings on 94babb1b2, which differs from the head outside .plan only in spec/CHANGES.md. DRT pin and verify report came out the same; `drt --profile pr` 229 functions, 44,407 cases, no divergence; `verify --gate` passes. The six static parts are green on the head.
- **A second reader:** a868d9042a7000864 approved the code of 4e5c4264a (as 50c3c0ec2) and 50f9969db. That reader did not look at the generated files and ran no test on this head.
