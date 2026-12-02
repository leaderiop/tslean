---
id: T-P6-40
title: "The frozen RETIRED census rows are pinned whole by a test (fields no rendered row shows can change silently today)"
phase: P6
lane: process
status: done
owner: wf33-impl-T-P6-40
claimed_at: 2026-12-02T00:38:01Z
size: S
priority: normal
depends_on: [T-P6-29]
human_gate: null
touches:
  - "tests/census-generality.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-40 — retired census rows cannot drift

> **Found by:** T-P6-29's reviewer (wf30, 2026-12-01, non-blocking finding 1).

## Goal

T-P6-29 froze the last rows of luxon and compare-versions in a `RETIRED` constant, from which `retired.md` is generated. Fields that no rendered row shows (`errorDiagnostics`, `unattributedDiagnostics`, `project`, `valueRate`, `summary.reexport`/`refused`) could be edited with no test or `--check` failing. Pin the whole literal against its source of truth: the census rows at commit 11abcc5b, read with `git show` in the test (or a committed snapshot of those rows if the test must stay offline from git history; justify the choice).

## Acceptance criteria

- [x] `npx vitest run tests/census-generality.test.ts` green
- [x] mutating any one field of `RETIRED`, including the unrendered ones, fails the test (cite 3 such mutations)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- From T-P6-29's review.

### 2026-12-02T00:55Z · wf33-impl-T-P6-40 · in-progress → review
- Did: `tests/census-generality.test.ts` gains one test, "is the census of 11abcc5b whole: every field of every row, the summary without its ranking, nothing added (T-P6-40)". It reads `census.json` at `11abcc5b` with `git show` (`execFileSync`) and asserts `RETIRED` `toStrictEqual` to `{ commit: "11abcc5b", censusVersion, retiredLibraries, summary, libraries }`. `summary` is the census summary minus `codeRanking`, `libraries` is the census rows whole, and `retiredLibraries` is the census library names that are not in `GENERALITY_GROUPS.scored` (D-13 §7). Because the equality is strict and covers the whole object, a changed, added or removed field at any depth fails.
- Choice (git show, not a committed snapshot): the commit is the source of truth and cannot change. A snapshot would be a second copy that one edit could change together with `RETIRED`. `git show` reads only the local object store (no network), and this repo is not shallow (`git rev-parse --is-shallow-repository` → false). The commit is spelled in the test, not read from `RETIRED.commit`, so a mutated `commit` cannot move the source. Cost: a shallow clone without `11abcc5b` would fail this test. It is the only test of its kind, and the error names the missing object.
- Scope note: because the test spawns `git`, rule (d) of `tests/vitest-projects.test.ts` required classifying it: one `SPAWNING_TESTS` entry in `vitest.config.ts`. Before the entry: `npx vitest run tests/vitest-projects.test.ts` → 1 failed, "tests/census-generality.test.ts (reaches a child-process API …): add it to SPAWNING_TESTS". §8 (owner decision 2026-12-01) makes a membership-only `SPAWNING_TESTS` change no touch and keeps it out of §7 exception (b), so `touches` is unchanged.
- Acceptance:
  - `npx vitest run tests/census-generality.test.ts` → exit 0, 37 passed (also `--project spawning`: 37 passed)
  - mutations of `RETIRED` in `scripts/lib/census-generality.mjs`, each applied alone and reverted, every one killed by the new test: luxon `errorDiagnostics` 289→290; zod `unattributedDiagnostics` 0→1; compare-versions `project` `…/tsconfig.ts-lean.json`→`…/tsconfig.json`; luxon `translation.valueRate` 0.8462→0.8461; `summary.reexport` 21→22; `summary.refused` 561→560; `censusVersion` `/0`→`/1`; zod `problem` null→"x"; extra top-level field `extra: 1`; `retiredLibraries` + zod (the byte-for-byte test also fails); `summary.codeRanking: []` added. Control: with main's test file, luxon `errorDiagnostics` 289→290 → 36 passed (the mutation survives on main, as the task's Goal describes).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): the diff touches no `scripts/**`, and its `vitest.config.ts` change is membership-only).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 603 tasks valid (2 warnings, active-overlap warnings of other tasks); no generator output can change (the diff is test and config only).
- Pre-review gate: no `packages/<pkg>` in the diff, and no check-step input changes. Membership-only config change: `npx vitest run tests/vitest-projects.test.ts tests/census-generality.test.ts` → 2 files, 44 passed.
- Implementer mutations (the new guard is the test): every one above, `mutation → killing test` = "is the census of 11abcc5b whole … (T-P6-40)". No survivors.
- `git diff --stat main...HEAD`: the task file, `tests/census-generality.test.ts` (+30), `vitest.config.ts` (+1, `SPAWNING_TESTS` only). No tracker edits.
- Load during the runs: `cat /proc/loadavg` 16.41 18.60 25.34.
- Open: none.


### 2026-12-02T01:45Z · wf33-rev-T-P6-40 · review → review (approved (train))
- §9.1: diff = task file, `tests/census-generality.test.ts` (+30), `vitest.config.ts` (+1, `SPAWNING_TESTS` membership only, inside touches per §8, not §7 exception (b)). Matches the Goal; the `git show` choice is justified (repo not shallow: `git rev-parse --is-shallow-repository` → false; `git cat-file -t 11abcc5b` → commit). Tracker diff vs main: empty. Deviation (the config entry) accepted: without it rule (d) fails, and §8 makes it no touch.
- §9.2 acceptance re-run: `npx vitest run tests/census-generality.test.ts tests/vitest-projects.test.ts` → 2 files, 44 passed; `npx vitest run --project spawning tests/census-generality.test.ts` → 37 passed.
- §9.3 independent mutations of `RETIRED` (each alone, reverted; run with `-t "is the census of 11abcc5b whole"`): `summary.valueTranslationRate` 0.8947→0.8948 killed; luxon `translation.types.refused` 0→1 killed; compare-versions `problem` null→undefined killed; luxon added `extra: undefined` killed; zod added `foo: 1` killed; `retiredLibraries` order swapped killed; `commit` 11abcc5b→11abcc5c killed; luxon `translation` key reorder survives (equivalent: object key order is not data; the renderer reads fields by name). Test mutations: `toStrictEqual`→`toEqual` with luxon `extra: undefined` survives, so `toStrictEqual` is load-bearing and its loss is detected by that probe; expectation `libraries` sliced to 2 rows → killed.
- §9.4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 603 tasks valid (2 warnings: other tasks' overlap, stale tracker on a branch by design).
- §9.5 rebase onto main 087211be: already up to date. R4: no regenerated artifact listed. Pre-merge gate: no `packages/<pkg>` in the diff, no check-step input changed; `npx vitest run tests/vitest-projects.test.ts tests/census-generality.test.ts tests/census-generality-fresh.test.ts` → 3 files, 48 passed. Full `pnpm check` left to the merge train (§9.1). Load: 13.41 16.64 23.93.
- Verdict: approved (train)
- train: ready

### 2026-12-02T02:40Z · wf33-train-1 · review → done
- full gate: train wf33-train-1, `pnpm check` → exit 0 on the stack top ff09a111 (T-P6-40 + T-TRK-41 on main 087211be); vitest 373 files, 12967 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline-only: yes); `run-check: all steps passed`. Load at start 20.85, at end 17.29.
- Main moved during the gate (087211be → 3132e0b8: plan and report files only: T-VAL-EXIT merge, T-P6-08 plan amendments; no package, script or check-step input). §9.1 step 6 / §9 step 3: stack rebased onto 3132e0b8 cleanly; re-ran `node scripts/check-plan.mjs` → exit 0; check-steps 10-plan-lint, 11-dod-table → ok; `pnpm typecheck:packages` → exit 0; `npx vitest run tests/check-plan.test.ts tests/census-generality.test.ts tests/vitest-projects.test.ts` → 3 files, 233 passed.
- Ticks "`pnpm check` exits 0". Merged by the train (`--ff-only`, stack position 1 of 2).
