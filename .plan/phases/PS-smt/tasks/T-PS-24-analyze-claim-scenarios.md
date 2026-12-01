---
id: T-PS-24
title: "Acceptance scenarios for the analyze claim levels (BEH-EL-011) and the report refusal (BEH-EL-010)"
phase: PS
lane: smt
status: done
owner: wf17-impl-T-PS-24
claimed_at: 2026-12-01T01:35:52Z
size: M
priority: normal
depends_on: [T-PS-09]
human_gate: null
touches:
  - "features/ts_lean_analyze.feature"
  - "features/ts_lean_analyze.steps.test.ts"
  - "features/step-definitions/AnalyzeSteps.ts"
  - "features/README.md"
  - "fixtures/analyze-claims/**"
  - "fixtures/README.md"
  - "spec/behaviors/003-claim-levels.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-257
---

# T-PS-24 — Acceptance scenarios for the analyze claim levels and the report refusal

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-09](T-PS-09-ps09-normative.md)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)
> **Found by:** the T-PS-09 review (wf14-rev-T-PS-09, 2026-11-30, finding 1), filed by wf14-impl-T-PS-09 (PROTOCOL §6 step 5).

## Goal

The user-visible half of ADR-EL-015 that `ts-lean verify` does not cover has @REQ-EL acceptance scenarios executed against the real CLI: what `ts-lean analyze` reports for a counterexample, an `unsat` answer and a timeout or `unknown`, and `ts-lean report`'s refusal of a document whose recorded level the judges do not re-derive.

## Why

Harness CC-P3 (template T-5) accepts an ADR only when its behavior, invariant **and** scenario have landed. T-PS-09 landed BEH-EL-010..012 and INV-EL-011/012, but the only scenarios are REQ-EL-012 BDD-S41/S43/S45 (`features/ts_lean_verify.feature`), which cover BEH-EL-012 (PROVEN/UNPROVEN from `ts-lean verify`). BEH-EL-011 and the analyze/report half of BEH-EL-010 are enforced by unit and CLI tests and check-step 90, but have no scenario. T-PS-EXIT's acceptance does not re-check this, so without this task ADR-EL-015 would be flipped without its scenario.

## Read first

- `spec/behaviors/003-claim-levels.md` (BEH-EL-010, BEH-EL-011), `spec/invariants.md` INV-EL-011/012
- `packages/cli/src/claims.ts` (`judgeSpec`, `judgeFidelity`), `packages/cli/src/commands/analyze.ts` (`queryEvidence`, `claimInvariants` at the write), `packages/cli/src/commands/report.ts` (the refusal)
- `features/ts_lean_verify.feature` + `features/step-definitions/VerifySteps.ts` (the CLI-driven scenario pattern, REQ-EL-012)
- `features/README.md` (conventions, the execution-state table), `.harness/20-appendices/templates.md` T-5
- `packages/cli/test/analyze.test.ts`, `packages/smt/test/replay-rules.test.ts` (how the existing tests reach each outcome)

## Deliverables

- `features/ts_lean_analyze.feature` (next free BDD-F and BDD-S ids, a new REQ-EL id registered as REQ-EL-012 was in CCR-EL-172) with `@REQ-EL` scenarios for at least:
  1. a counterexample the replay on the real TypeScript confirms is REFUTED, with its witness;
  2. a counterexample the replay does not confirm is `unconfirmed` with its reason, never REFUTED and never BOUNDED;
  3. a spec whose every planned query is `unsat` is BOUNDED(N) at the smallest depth;
  4. a solver timeout or `unknown` answer stays `unknown` with its reason;
  5. `ts-lean report` (or `analyze`) refuses to write a document whose recorded level the judges do not re-derive (BEH-EL-010).
- the steps file and step definitions, driving the real `ts-lean analyze` / `ts-lean report` CLI (Z3 at `/usr/bin/z3`); fixtures under `fixtures/apps/analyze-claims/` with provenance rows.
- citations: BEH-EL-011 and BEH-EL-010 in EL-BEH-003 name the new scenarios (replacing the "T-PS-24" pointer T-PS-09 left there), INV-EL-011/012 **Enforcement** name them, `spec/traceability.md` §2/§4 rows; a CCR row.

## Instructions

1. Reserve a CCR in the claim commit (PROTOCOL §8).
2. Reach each outcome through the CLI, not by calling the judges directly. If an outcome cannot be produced deterministically through the CLI (e.g. a solver timeout), use a documented, deterministic CLI knob (a tiny timeout on a query that needs more), and record why in the feature's comment; never a scenario that can flake under load.
3. Register the feature in `features/README.md` (execution-state table, change history).

## Acceptance criteria

- [x] `pnpm vitest run features/ts_lean_analyze.steps.test.ts` → exit 0, every new scenario executes (none `@skip`)
- [x] mutation: making `judgeSpec` return REFUTED for an unconfirmed replay, or BOUNDED for an `unknown` query, fails a scenario
- [x] spec gates (`check-registries`, `check-links`, `check-ccr`) exit 0; BEH-EL-010/011, INV-EL-011/012 and traceability cite the scenarios
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A timeout scenario that depends on machine speed flakes under load (PROTOCOL §11.10). Prefer an input that makes the outcome independent of time.
- Read TSL-S8 style counts from `summary.queries.unconfirmed`, not `summary.unconfirmed` (T-PS-21).

## Out of scope

- The ADR-EL-015 flip (T-PS-EXIT). The TESTED/ASSUMED levels of the combined report (CLAIM epic).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T03:05Z · wf17-impl-T-PS-24 · in-progress → review
- Did: `features/ts_lean_analyze.feature` (BDD-F14, new REQ-EL-013, six @REQ-EL-013 scenarios BDD-S46..S51, none `@skip`, `@timeout-900000` like BDD-F13) + `features/ts_lean_analyze.steps.test.ts` (runner) + `features/step-definitions/AnalyzeSteps.ts` (spawns the real `ts-lean analyze` / `verify` / `report`; asserts only what the CLI wrote, never calls a judge; all output in a per-scenario temp dir, removed by the next Given and an `afterAll`). Scenarios: S46 REFUTED with witness (`grantIgnoringRevocation`, input `{allowed: true, revoked: true}`, returned false, expected true, replayStatus ok, stdout line); S47 `unconfirmed` with reason "not confirmed (havoc over-approximation): the real result satisfies every ensures…" (`squareIsNonNegative`, real result `true`, no row REFUTED/BOUNDED, stdout "unconfirmed model — not a confirmed bug", summary 1/2/1/1, TSL-S8 1 of 6); S48 BOUNDED: `flagAsBit`'s `spec` and `no-fail` queries both BOUNDED at depth 3; S49 timeout: `countIsNonNegative` BOUNDED(3) at the default timeout, then `unknown` "timeout after 1ms" under `--timeout 1` (summary 0/0/0/5); S50 model escape `unknown` (`firstIsBoolean`); S51 `ts-lean report` (real verify of the fixture + analyze + a DRT report that ran nothing): honest run has no `smt input:` failure and `squareIsNonNegative` spec `unconfirmed`; after forging the analyze summary (refuted +1, unconfirmed −1, rows untouched) exit 1, FAIL `smt input: summary.refuted: recorded 2, re-judged 1` and `… summary.unconfirmed: recorded 0, re-judged 1`, the combined spec level stays `unconfirmed`, 1 REFUTED spec. Fixture `fixtures/analyze-claims/` (`tsconfig.json`, `claims.ts`, `drt-ran-nothing.json`) + provenance row in `fixtures/README.md`. Citations (CCR-EL-257, reserved in claim commit 6745a611): EL-BEH-003 rev 1.1 (BEH-EL-010 paragraph naming BDD-S46..S51; BEH-EL-011 and the closing paragraph replace the T-PS-24 pointers), EL-INV rev 1.9 (INV-EL-011 Enforcement + BDD-S51, INV-EL-012 Enforcement + BDD-S46..S50, pointer removed), EL-RTM rev 1.5 (§2 both rows, §4 new steps-file row, §5 REQ-EL-013 row), spec/README rev 1.257 (CCR-EL-257 entry), EL-FEAT rev 1.4 (execution-state row S46..S51, runner list, change history).
- Acceptance:
  - `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0, 6 passed (6), none skipped (~21 s; S51 ~12-19 s for the verify Lake build)
  - mutation M1 (`judgeSpec`: `if (q.replay.confirmed)` → `if (true)`, unconfirmed replay → REFUTED) → 3 failed (S47 the target, S48, S51); M2 (`judgeSpec`: an `unknown` query pushes depth 0 instead of `unknown ??= …`, unknown → BOUNDED) → 6 failed (S49, S50 the targets); both restored (`git checkout`)
  - `node spec/scripts/check-registries.mjs` → exit 0; `node spec/scripts/check-links.mjs` → exit 0; `node spec/scripts/check-ccr.mjs` → exit 0; BEH-EL-010/011, INV-EL-011/012 and traceability §2/§4/§5 cite the scenarios (above)
  - `pnpm check` exits 0 → deferred to §9 step 5 (PROTOCOL §7 as amended 2026-12-01; no §7 exception (a)/(b): the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, `vitest.config.*` or `schema.ts`)
- Cheap gates: `pnpm typecheck:packages` → exit 0 (no package changed; `features/` is under no tsc project); `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (551 tasks valid, 1 warning: stale tracker, by design on a branch); no generator output can change (no TSIR, corpus or digest input touched): check-step 72 `gen-tsir-goldens --check` → exit 0 (51 goldens byte-identical, the fixture is outside `fixtures/apps`).
- Pre-review gate: no `packages/<pkg>/` in the diff, so no package suite; the gherkin project (the suite the diff touches) `npx vitest run --project gherkin` → exit 0, 6 files, 37 passed; `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → exit 0, 39 passed (gherkin step files are exempt from rule (d), no `vitest.config.ts` change needed); check-steps one at a time: 10-plan-lint 0, 11-dod-table 0, 12-fixture-types 0, 72-tsir-goldens 0. Determinism: two `analyze` runs of the fixture → byte-identical reports (`cmp`).
- Tree: see `git rev-parse HEAD^{tree}` at the status commit; base 6745a611 (main at claim).
- Baseline-only: n/a for the implementer (full run is the reviewer's, §9 step 5).
- Probes (implementer mutations): M1, M2 above (killed). M3 `combineClaims` without the `smt` input in its `claimInvariants` loop → S51 fails (`-t "summary claims"`, 1 failed). The diff adds no production guard, branch or fallback (scenarios, fixture and docs only). One test-side catch during the gate: the first draft named the fixture-dir constant `FIXTURE`; `tests/test-tree-purity.test.ts` reads every `features/` constant as a shared repository path and then flagged its own `writeFileSync(FIXTURE…)` controls; renamed to `ANALYZE_CLAIMS_DIR` (commit 3 of the branch).
- Regenerated artifacts: unchanged (none listed, none touched).
- Flakes: none (load 7-10 during the runs).
- Evidence: branch tsl/T-PS-24-analyze-claim-scenarios, commits 709d8df4, b38bcffc, + the rename and this status commit.
- Deviations:
  1. Touches amended (§6.3): `fixtures/apps/analyze-claims/**` → `fixtures/analyze-claims/**`. `fixtures/tsconfig.json` includes `apps/**/*.ts`, so a `.ts` under `fixtures/apps/analyze-claims/` would join the corpus (TSIR goldens, Lean corpus, digest, census, DRT pin; none in touches) and the scenario project would be the whole corpus. `fixtures/analyze-claims/` is a new path no other task touches (§3 rule 4 trivially holds); the Deliverables line still says `fixtures/apps/…` (left as written, plan text).
  2. All scenarios run with `--lean-replay off` (a documented CLI knob): the oracle build of `--project` adds a Lake build per analyze run, and BEH-EL-011 says the oracle never changes a solver query's level; the feature header says so and EL-BEH-003 records that the Lean-oracle requirement has no scenario (its tests stand).
  3. Deliverable 5 (the refusal): the literal "refuse to write" of BEH-EL-010 is the command's self-check on its own document, an internal-error path no CLI input reaches (`report.ts` reaches it only through the `combine` seam, covered in `report.test.ts`). BDD-S51 covers the user-visible half instead: `ts-lean report` does not take a level from an input the judges do not re-derive (exit 1, the re-judged count named, the re-derived level kept). EL-BEH-003 states this split explicitly.
  4. The timeout scenario uses `--timeout 1` (Instructions 2): deterministic because the driver races each check against a 4 ms wall clock and the first check alone waits for the solver's WebAssembly start-up (tens of ms; later checks queue behind it); load only makes it surer. The step accepts either timeout wording (`timeout after 1ms` or `solver returned unknown (timeout 1ms or undecided)`). A time-independent `unknown` is covered separately (S50, model escape).
- Open (observations, not filed; for the reviewer/orchestrator): (a) in an `smt-analyze/4` row the confirmation fact IS the verdict word: relabelling an `unconfirmed` row whose `replayStatus` is `ok` as REFUTED and re-summing the summary passes `claimInvariants` and `ts-lean report` headlines it REFUTED (the judges cannot tell forged evidence; the reason prose still says "not confirmed"). (b) a model satisfying `//@ requires x >= 0` was first replayed as `x = -0.5` ("the decoded inputs violate the requires") in a probe (`(x) => x + 1 > x`), and `squareIsNonNegative`'s witness is `-0.5`: the first fraction decoding may drop the model's sign; worth a look in `reify.ts` FRACTION_DECODINGS (outcome still `unconfirmed`, never a false claim).
- Next: reviewer: §9 steps 1-4, then the single full run; S51 needs Lake (`PATH=$HOME/.elan/bin:$PATH`) like BDD-F13.

### 2026-12-01T03:40Z · wf17-rev-T-PS-24 · review → in-progress (changes requested)
- Reviewed: branch tsl/T-PS-24-analyze-claim-scenarios at b9a3ff40 (base 6745a611), PROTOCOL §9 steps 1-4; step 5 (rebase + full check) not run because the outcome is a change request.
- Step 1: the diff stays in `touches` (13 files incl. the task file); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations 1 (fixture outside `fixtures/apps`: `fixtures/tsconfig.json` includes `apps/**/*.ts`), 2 (`--lean-replay off`), 3 (BDD-S51 as the user-visible half of the refusal) and 5 (constant rename) accepted. Deviation 4 (`--timeout 1`): accepted; note the margin is speed-dependent in the *fast* direction: the checks of the timeout run are issued sequentially, one per 4 ms race (6 queries ≈ 24 ms), and all must lose the race before z3-solver's `init()` finishes; measured here `import + init()` ≈ 75 ms (load 7), so the margin is about 2-3x, and adding functions to `claims.ts` shrinks it.
- Step 2 (acceptance, re-run): `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0, 6 passed; `check-registries`, `check-links`, `check-ccr` → exit 0 each; citations present in EL-BEH-003, INV-EL-011/012, EL-RTM §2/§4/§5.
- Step 3 (reviewer mutations, independent of M1-M3, each run on the whole feature file, restored with `git checkout`):
  - R1 `judgeSpec`: a `timeout…` unknown query pushes depth 3 instead of `unknown ??=` → killed (1 failed, S49)
  - R2 `isConfirmed` (analyze.ts) ignores `evidence.confirmed` (ran = confirmed) → killed (3 failed)
  - R3 `solveOne` skips the escape tier (`if (false)`) → killed (3 failed)
  - R4 `runTier`: a wall-clock timeout answers `unsat` → killed (1 failed, S49)
  - R5 smt `claimInvariants` compares only `summary.functions` → killed (1 failed, S51)
  - **R6 `judgeSpec`: `depths.push(q.depth)` → `depths.push(q.depth - 1)` (a function BOUNDED at depth 3 judged BOUNDED(2)) → SURVIVED (6 passed)**
  - T1 feature S46 expected `"true"` → `"false"` → killed; T2 forge step writes nothing → killed (S51); T3 timeout step drops `--timeout` → killed (S49)
- Step 4 (cheap gates): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (stale-tracker warning, by design on a branch); `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 0, 39 passed; `npx vitest run --project gherkin` → 0, 6 files, 37 passed.
- Findings (to fix before re-review):
  - [ ] F1 (R6 survivor; Deliverable 3 "BOUNDED(N) at the smallest depth"): BDD-S48 asserts only the per-query rows' `depth`, which is the solver's fact (`plainFacts(s)` in analyze.ts), not the judged level. The judged BOUNDED(N) of the function is user-visible only in `ts-lean report` (`declarations[].spec.headline` = `{"level":"BOUNDED","depth":3}` for `v:claims.ts#flagAsBit`, and for `countIsNonNegative`), and no scenario asserts it, so a wrong N from `claims.ts` `judgeSpec` passes every scenario. Add a step that asserts the combined (judged) level, e.g. in BDD-S51 (which already runs `report`) or a report run in S48: `the combined spec level of "flagAsBit" is BOUNDED at depth 3` reading `headline.level` and `headline.depth`; then show R6 is killed. Also correct the AnalyzeSteps.ts header claim "a wrong judgement in packages/cli/src/claims.ts fails a scenario" if any judged fact remains unasserted.
  - [ ] F2 (PROTOCOL §6 step 5): the two observations in "Open" are discovered gaps and were left unfiled. (b) (a model satisfying `//@ requires x >= 0` decoded as `x = -0.5`: a sign dropped by a fraction decoding in `packages/smt/src/reify.ts`, which loses a refutation) is a candidate soundness-adjacent bug: file it as a task with the probe that reproduces it (plan commit on `main` under the lock), or record the evidence that it is not a bug. For (a) (a relabelled `smt-analyze/4` row passes `claimInvariants`), file it or state why it is by design (the judges cannot authenticate evidence), so the orchestrator does not lose it.
- Baseline-only: n/a (no full run; change request).

### 2026-12-01T02:10Z · wf17-impl-T-PS-24 · in-progress → review
- Did (review findings of wf17-rev-T-PS-24):
  - [x] F1: BDD-S51's honest `ts-lean report` run now asserts the judged spec headline of every fixture function: `grantIgnoringRevocation` REFUTED, `squareIsNonNegative` unconfirmed, `flagAsBit` and `countIsNonNegative` `{"level":"BOUNDED","depth":3}` (deep-equal on `declarations[].spec.headline`), `firstIsBoolean` unknown. New step `the combined spec level of {string} is BOUNDED at depth {int}`; the `… is unconfirmed` step generalised to `… is {word}` (REFUTED / unconfirmed / unknown). A feature comment above BDD-S48 says the judged BOUNDED(N) is asserted in BDD-S51 (the rows carry only the solver's per-query depth). The AnalyzeSteps.ts header no longer claims every wrong judgement fails: it states that the judged per-function level is asserted through the analyze summary counts and the combined spec headline (BDD-S51), the rows through the per-query solver facts. EL-BEH-003 (BEH-EL-011 paragraph) and EL-INV (INV-EL-012 Enforcement) name BDD-S51 for the judged BOUNDED(3) (same CCR-EL-257 change; no revision bump: the rev 1.1 / 1.9 entries of this task already describe the citations).
  - [x] F2 (a): filed as **T-PS-25** on `main` (plan commit ca46d6d9, under the lock; T-PS-EXIT depends on it, with a todo → todo entry there). Reproduced first: `analyze` of `fixtures/analyze-claims/`, then the `squareIsNonNegative` spec row relabelled `unconfirmed` → `REFUTED` with `summary.refuted/unconfirmed` and `summary.queries.refuted/unconfirmed` re-summed → `claimInvariants` returns `[]` for both the honest and the forged document. Cause: `rowEvidence` in `packages/cli/src/claims.ts` builds `confirmed: row.verdict === "REFUTED"`, which contradicts INV-EL-011's "no level is derived from a producer's own label". The task leaves the choice (a recorded confirmation fact, or the limit stated in INV-EL-011) to its implementer.
  - [x] F2 (b): **not a bug**, evidence: the `-0.5` is not a decoding of the model's sign. `FRACTION_SETS` (`packages/smt/src/reify.ts:87-90`) has a positive set `[0.5 … 7.5]` and a negative set `[-0.5 … -7.5]`; `replayModel` (`reify.ts:675-704`) tries `"model"` (the model's own magnitude), then the positive set, then the negative set, returns on the first confirmation, and otherwise reports the **last** attempt's evidence. So an unconfirmed row's recorded input/reason is the negative set's (here "the decoded inputs violate the requires"), and no refutation is lost: the model's own decoding and the positive set are replayed first. Re-run of the probe `//@ requires x >= 0` / `//@ ensures __result` / `(x: number): boolean => x + 1 > x` through `ts-lean analyze --lean-replay off`: `1 REFUTED`, `input {x: Infinity}  returned false`, `replayStatus: ok` (the real refutation). The only residue is presentational (an unconfirmed row shows the last decoding tried, not the model's), not a claim-level issue; not filed.
- Acceptance:
  - `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0, 6 passed (6)
  - mutation R6 (`judgeSpec`: `depths.push(q.depth)` → `depths.push(q.depth - 1)`) → 1 failed (BDD-S51, `expected: { level: 'BOUNDED', depth: 3 }`), 5 passed; restored with `git checkout packages/cli/src/claims.ts`. M1/M2 unchanged (no production change).
  - `minOf` → max in the BOUNDED depth: equivalent on every CLI-reachable input (one `--depth` per analyze run, every query of a run is solved at that depth, `analyze.ts:706`), so no scenario can tell them apart; recorded, not a survivor to fix.
  - `node spec/scripts/check-registries.mjs` 0; `check-links.mjs` 0; `check-ccr.mjs` 0
  - `pnpm check` exits 0 → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (stale-tracker warning, by design on a branch; main now carries T-PS-25); no generator input touched.
- Pre-review gate: no `packages/<pkg>/` in the diff; `npx vitest run --project gherkin` → 0, 37 passed; `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 0, 39 passed; check-steps 10-plan-lint 0, 11-dod-table 0.
- Baseline-only: n/a (full run is the reviewer's).
- Flakes: none (load 7.7-8.3).
- Deviations: none beyond the earlier entry's; no touches change.
- Open: none. Next: reviewer re-runs F1/F2 checks and the single full run (§9 step 5); the branch base is 6745a611, main has since gained ca46d6d9 (plan-only).

### 2026-12-01T02:55Z · wf17-rev-T-PS-24 · review → done (approved)
- Reviewed: branch tsl/T-PS-24-analyze-claim-scenarios at 8c967c15 (findings F1/F2 of the change request), PROTOCOL §9 steps 1-5; rebased onto main 11abcc5b → 18f209dc (clean, 7 commits; main gained only plan commits).
- Step 1: diff stays in `touches` (13 files, no change since the first review beyond features/ts_lean_analyze.feature, features/step-definitions/AnalyzeSteps.ts, spec/behaviors/003-claim-levels.md, spec/invariants.md and this file); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Findings:
  - [x] F1: BDD-S51 asserts the judged headline of every fixture function (`flagAsBit` and `countIsNonNegative` deep-equal `{level: BOUNDED, depth: 3}`); header and citations corrected. Verified by R6 below. No revision bump for the EL-BEH-003/EL-INV wording: accepted (same CCR-EL-257 change, spec gates green).
  - [x] F2(a): T-PS-25 exists on main (ca46d6d9, `.plan/phases/PS-smt/tasks/T-PS-25-smt-row-confirmation-from-verdict.md`, T-PS-EXIT depends on it). The 03:20Z timestamp in that T-PS-EXIT entry is cosmetic: accepted.
  - [x] F2(b): not a bug, verified independently in `packages/smt/src/reify.ts`: `FRACTION_SETS` holds a positive and a negative set, `replayModel` tries `"model"`, then the sets in order, returns on the first confirmation and otherwise reports the last attempt, so the `-0.5` is the negative set's, and no refutation is lost.
  - `minOf` → max equivalence (one `--depth` per run): accepted.
- Step 2 (acceptance, re-run): `npx vitest run features/ts_lean_analyze.steps.test.ts` → exit 0, 6 passed (6); `node spec/scripts/check-registries.mjs` 0, `check-links.mjs` 0, `check-ccr.mjs` 0; citations present.
- Step 3 (reviewer mutations, each on the whole feature file, restored from a copy):
  - R6 `judgeSpec` `depths.push(q.depth - 1)` → killed (S51, `expected: { level: 'BOUNDED', depth: 3 }`)
  - R7 `judgeSpec` `unknown ?? unconfirmed ?? BOUNDED` (priority swap) → survives the feature (no fixture function has both an unconfirmed and an unknown query; not a Deliverable), killed by `packages/cli/test/claims.test.ts` (1 failed)
  - R8 `headline` order with REFUTED last, R9 `headline` fallback only `unconfirmed` → survive the feature: equivalent on its inputs (the smt input is the only spec source per declaration in these scenarios; the multi-source headline is CLAIM-epic scope, Out of scope)
  - T4 feature `flagAsBit … depth 3` → `depth 2` → killed; T5 `firstIsBoolean is unknown` → `unconfirmed` → killed; T6 `grantIgnoringRevocation is REFUTED` → `unknown` → killed; T7 BOUNDED step expects `depth + 1` → killed
- Step 4 (cheap gates): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (551 tasks valid, stale-tracker warning, by design on a branch); `npx vitest run --project gherkin` → 0, 6 files, 37 passed; `npx vitest run tests/vitest-projects.test.ts tests/test-tree-purity.test.ts` → 0, 39 passed.
- Step 5: R4: no regenerated artifact listed or changed (nothing to regenerate). Full `pnpm check` once on the rebased tree 18f209dc (detached, worktree): exit 0, "run-check: all steps passed"; vitest 3 failed | 12299 passed (12302), the 3 failures are the KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` tests (INV-QD-018), nothing else. Load 11-13 during the run.
- Baseline-only: yes.
- Flakes: none.
- Outcome: approved; acceptance line "`pnpm check` exits 0" ticked from this run.
- Main moved after the full run (T-CHK-48 merged, a39ad8da: `packages/front/src/mono.ts`, `packages/front/src/lower/module.ts`, a new front test; no package this task touches): rebased onto a39ad8da and re-ran what those commits can affect (§9 "If main moved"): `pnpm typecheck:packages` 0; `npx vitest run packages/front` → 0, 96 files, 7124 passed; `npx vitest run features/ts_lean_analyze.steps.test.ts` → 0, 6 passed; check-steps 71-tsir-determinism 0, 72-tsir-goldens 0, 74-corpus-lean 0 (one at a time). Full gate not re-run (the new commits touch no package of this task).
