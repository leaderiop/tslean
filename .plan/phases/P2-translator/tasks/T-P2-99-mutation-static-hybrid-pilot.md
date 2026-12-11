---
id: T-P2-99
title: "Static and hybrid mutant pilot: Phase B on lean-tokens.ts, Phase C on one hybrid-heavy translate file, and the audit-cycle projection"
phase: P2
lane: process
status: done
owner: wf45-impl-T-P2-99
claimed_at: 2026-12-11T11:14:00Z
size: M
priority: normal
depends_on: [T-P2-94, T-P2-96]
human_gate: null
touches:
  - ".reports/tsl/mutation-pilot/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-99 — Static and hybrid pilot

> **Status:** `done` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 8 and 12.

## Goal

A committed measurement table gives the real cost per mutant of the audit profile's Phase B (only-static) and Phase C (hybrid re-confirmation), every Phase A kill that Phase C reverses, and a full audit-cycle projection for tsir, front and translate under §14 load.

## Why

`ignoreStatic` is not a sound score definition (573 only-static translate mutants dropped; hybrid runtime-only activation can give false kills), so the audit profile (T-P2-100) adds Phases B and C. The T-P2-68/70 handoffs put a full non-`ignoreStatic` translate run at about 150 machine-hours; the staleness bound and exit binding (T-P2-108) and owner gate H-16 depend on a measured projection, not a guess.

## Read first

- D-15 Decision 8 and 12; T-P2-68's and T-P2-70's handoffs (static cost about 5.5 min per mutant, 6,827 static mutants).
- `scripts/mutation-enumerate.mjs` (T-P2-94), the seeded primitive (T-P2-96).

## Deliverables

- `.reports/tsl/mutation-pilot/README.md`: the measurement table (per phase and file: mutants, wall time, CPU time, cost per mutant, concurrency, sampled load), the list of Phase A kills reversed by Phase C (mutant keys), and the projection.
- `.reports/tsl/mutation-pilot/*.json`: the raw counts behind the table (canonical JSON; the full Stryker reports go to the ledger or `.tmp`, not here).

## Instructions

1. Phase B: run exactly the only-static mutants of `packages/translate/src/lean-tokens.ts` (224) with `ignoreStatic` off and a full reload, at full scope through the seeded primitive, under the §14 load guard.
2. Phase C: choose one hybrid-heavy translate file from the T-P2-94 counts; re-run every hybrid mutant that a Phase A (iterate) run reported Killed or Timeout, with full activation, at full scope through the seeded primitive. Report each reversal.
3. Project a full audit cycle (Phase A + B + C) for tsir, front and translate under §14 load at observed loads 20 to 70, in machine-hours and wall-days at one runner slot. State the assumptions.
4. If the projection shows the audit profile cannot run on this machine at all, say so in the handoff: that goes to the owner as H-16; no phase is dropped.

## Acceptance criteria

- [x] a committed measurement table at `.reports/tsl/mutation-pilot/README.md` with Phase B and Phase C cost per mutant, and every reversed Phase A kill listed
- [x] a full audit-cycle projection for tsir, front and translate under §14 load at observed load 20 to 70 (input to T-P2-108 and H-16), with the figures recorded in the handoff
- [x] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Changing the profile table (T-P2-100); the cost-reduction fixes (T-P2-103..106).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-99"; record D-15.

### 2026-12-11T19:30Z · wf45-impl-T-P2-99 · in-progress → review
- Claim: plan commit 0de60cc3 on `main`. Branch `tsl/T-P2-99-mutation-static-hybrid-pilot`, base 8dcbb31b; measured tree = base (`src`, tests and Stryker configs unchanged).
- Did: `.reports/tsl/mutation-pilot/README.md` (measurement table, reversals, class counts, projection, H-16 paragraph, method) + canonical figures `runs.json`, `reversals.json`, `counts-translate.json`, `plan-model.json`, `projection.json` + `method/` (capture.mjs plan-only capture; build-seed.mjs cost-only seed; run-phase.mjs = `seededRerun(seed, R)` driver; run-scoped.sh = per-run systemd --user scope for cgroup CPU; stryker-pilot.config.mjs = committed config with only `ignoreStatic` set per phase; plan-model.mjs; analyse.mjs; project.mjs). Raw outputs and the gzipped full reports stay in the worktree's `.tmp/pilot/` (gitignored), not committed (D-15 Decision 6).
- Runs (all `seededRerun` at full translate scope, 15,348 mutants instrumented, concurrency 4, each started with 0 other Stryker runs and load < 24; every run executed exactly R: 0 extra, 0 missing; dry run green):
  - Phase B `lean-tokens.ts` (224 only-static, ignoreStatic off): 9 Killed, 215 Survived; mutant phase 20,857 s wall; **93.1 s wall / 372.4 worker-s / 462.6 CPU-s per mutant**; load 4.4 / 9.6 / 26.7 (min/median/max).
  - Phase A `scope.ts` (83, iterate): 81 Killed, 2 Survived; 4.4 s / 17.5 worker-s / 14.3 CPU-s per mutant.
  - Phase C `scope.ts` (78 hybrids Phase A detected; ignoreStatic off): 77 Killed, 1 Survived; **7.7 s / 30.9 worker-s / 27.8 CPU-s per mutant**.
  - Phase A uniform sample (120 of the 14,686 iterate Run plans, first 120 by sha256("T-P2-99"+key)): 110 K, 6 S, 4 NC; 8.9 s / 35.5 worker-s / 42.1 CPU-s per mutant.
  - Phase C sample (60 detected hybrids of that sample): 59 K, 1 S; **37.4 s / 149.7 worker-s / 172.9 CPU-s per mutant**.
- Reversed Phase A kills (every one): `packages/translate/src/scope.ts:114:49-114:68 ConditionalExpression "true"`. Phase A: Killed by `backward-mode.test.ts` "… > is deterministic" (a collection-time vs in-test comparison under runtime activation). Phase C: Survived, 2,357 tests completed. It reversed in both independent pairs (scope and sample; the sample drew the key independently). 1 of 137 distinct Phase C targets. *(Corrected at the F2 fix, 2026-12-11: it survives only Stryker's in-process test set. The mutant makes every mutated parameter's post-state type the first parameter's; the repository's Lean-compiling tests kill it, 4 in `backward-mode.test.ts` and the `oracle-post-state.test.ts` suite, and the mutation config skips them by design.)*
- Projection (projection.json; one runner slot = one Stryker run at concurrency 4; machine-h = worker-h; wall-days at load ≤32 / 40 / 50 / 60 / 70, f(L) = max(1, L/32)):
  - translate A 144.8 machine-h (bracket 71.4 to 171.4); B 68.5; C 306.1 (63.2 to 761.6; 7,362 targets = 7,575 hybrids × 0.97); **translate cycle 519.4 machine-h, 5.43 / 6.78 / 8.48 / 10.17 / 11.87 wall-days**.
  - tsir (one full run, B/C empty under the committed profile table): 3.4 machine-h, 0.04 to 0.08 wall-days (T-P2-111's measured 51 min 34 s).
  - front (one full run, modelled: 23,125 static × 882 s dry-run net × k, k = 0.78 from Phase B, low 0.36 from the Phase C sample): **4,439 machine-h (low 2,026), 46.25 / 57.82 / 72.27 / 86.73 / 101.18 wall-days**.
  - **cycle, all three: 4,961.9 machine-h central (low 2,232.4, high 5,417.3); 51.72 / 64.65 / 80.81 / 96.97 / 113.13 wall-days central; low 23.28 to 50.93; high 56.46 to 123.51.** About 6,100 CPU-h central.
  - Assumptions are listed in README "Projection" and in projection.json `assumptions`.
- **H-16 (instruction 4):** the audit cycle can run on this machine, but it **cannot meet the 7-day staleness target at any load from 20 to 70**, even on the low bracket (23 to 51 wall-days at one slot). Front is 89 % of it, and no T-P2-103..106 fix reduces that. Translate alone fits 7 days only at load ≤ 40. This goes to the owner as H-16 (dedicated runner capacity of about 8 slots, a front cost change outside D-15 Decision 13's list, or the frozen-input exit procedure). No phase is dropped.
- Acceptance:
  - measurement table with Phase B and Phase C cost per mutant and every reversed Phase A kill → `.reports/tsl/mutation-pilot/README.md` "Measurement table" and "Phase A kills reversed by Phase C" (+ runs.json, reversals.json) → ticked
  - full audit-cycle projection for tsir, front and translate at load 20 to 70 → README "Projection" + projection.json, figures above → ticked
  - `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' | wc -c` → 0 → ticked
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, Lean config, schema or vitest config).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, the stale-tracker warning only, by design on a branch). No generator's output can change. The tracked-file scanners also pass on the new `.mjs`/`.sh` files: `node scripts/check-lean-seam.mjs`, `check-extract-callers.mjs` and `check-translate-imports.mjs` each → 0, and `npx vitest run tests/test-tree-purity.test.ts packages/cli/test/lean-toolchain.test.ts tests/vitest-projects.test.ts` → 3 files, 81 passed.
- Pre-review gate: no `packages/<pkg>/` file is in the diff (no package suite), and no check-step reads `.reports/tsl/mutation-pilot/`, so no check-step input changes.
- Implementer mutations (method scripts; no vitest file is in touches, so each guard is killed by a command check, as T-P2-102's method/ was):
  - M1 `stryker-pilot.config.mjs` TSL_PILOT_IGNORE_STATIC guard removed → with the variable unset the config loads silently with `ignoreStatic: false` (original: throws "must be 0 or 1") → killed
  - M2 seed rule (`build-seed.mjs`) → validated by the seeded probe capture: with seed minus R(Phase B) the plan has 224 Run plans, all in R, and "15124 of 15348 mutant result(s) are reused". Every phase run also had 0 extra and 0 missing.
  - M3 duplicate-key guard removed → a capture with a duplicated plan gives a seed of 15,349 (original: "duplicate mutant key") → killed
  - M4 reversal predicate counts Survived as detected → reversals.json empty (≠ committed) → killed
  - M5 load factor floor `max(1, ·)` removed → projection.json differs → killed
  - M6 Phase C targets = all hybrids instead of the detected share → projection.json differs → killed
- Determinism: analyse.mjs, plan-model.mjs and project.mjs were each run twice over the same raw files. runs, reversals, counts-translate, plan-model and projection were all `cmp`-identical, with no absolute paths.
- `git diff --stat main...HEAD`: 15 files, all under `.reports/tsl/mutation-pilot/**` plus the own task file. Tracker diff: empty.
- Deviations (for the reviewer):
  1. **Cost-only seed.** The seeded primitive (D-15 Decision 4) needs a seed holding every non-target mutant. No Phase A report of all of translate exists at C, and making one is the full iterate run (about 145 machine-h by this pilot). So the seed is built from the plan capture at C. Covered mutants are "Killed" by their first covering test, and uncovered ones are "Survived". Those are the results Stryker's differ reuses at an unchanged commit. The statuses are synthetic and are never cited. Full-scope instrumentation, the dry run and the ledger worker are real, and every run executed exactly R. It is not attestation evidence (README "Method").
  2. **Extra sample runs.** Besides the instructed Phase C on one file (`scope.ts`, the highest hybrid share at 96 %), I ran a uniform 120-mutant Phase A sample and its Phase C. One file's Phase C cost depends on where its killing tests run (`scope.ts`: a median of 4 tests completed; the sample: 138), so the projection needed a package-level basis. That added about 1 h 10 min of Stryker time.
  3. **Front is modelled, not measured.** No front mutation run can complete on the committed config without the T-P2-102 skip file, and a front Phase B/C pilot is not in this task. The front figure scales translate's measured static per-mutant cost by front's dry-run net. tsir uses T-P2-111's measured run. Both are stated in the assumptions.
  4. **Load 20 to 70 is modelled.** The runs were made under the §14 guard at load 2 to 27, and the projection scales them by f(L) = max(1, L/32).
  5. The Phase B CPU sampler was attached after its dry run, so its dry-run CPU is the median of the four sampled ones (marked `cpuDryRunEstimated`). The `run-scoped.sh` wrapper of that run exited 2 because I edited the script while bash was still reading it. The measured inner command had already finished (cpu.stat and the result written, "224 executed (0 extra, 0 missing)"), so the run stands.
  6. Finding for T-P2-69/T-P2-114: 215 of `lean-tokens.ts`'s 224 only-static mutants are survivors of Stryker's in-process test set under Phase B *(wording corrected at the F3 fix)*. Not fixed here (out of scope).
- Open: none. Next: T-P2-100 (Phase B/C cost per mutant), T-P2-108 and H-16 (projection).

### 2026-12-11T19:45Z · wf45-rev-T-P2-99 · review → in-progress (changes requested)
- Verdict: **changes requested**. The measurements, figures and projection hold. One committed evidence paragraph is factually wrong (below); the fix is text-only.
- §9 step 1: the diff is confined to `touches` (`.reports/tsl/mutation-pilot/**`) plus the own task file; tracker diff empty; `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' | wc -c` → 0. Deviations 1 to 6 judged against reproduced evidence: accepted (the cost-only seed's synthetic statuses are never cited; every run executed exactly R; front and load 40 to 70 are stated as modelled).
- §9 step 2 (re-run from the branch, never trusting the implementer's log):
  - `analyse.mjs .tmp/pilot <scratch>`, `plan-model.mjs` (same args as README Method), `project.mjs <scratch>` → runs, reversals, counts-translate, plan-model and projection are all `cmp`-identical to the committed files.
  - Independent raw-integrity script: R-phaseB = exactly the 224 only-static mutants of `lean-tokens.ts` in the cold capture; R-phaseA = all 83 `scope.ts` mutants; R-phaseC(-sample) = exactly the hybrids that the paired Phase A run reported Killed or Timeout (78 and 60); the sample R = the first 120 of the 14,686 iterate Run plans by sha256("T-P2-99"+key). Every run: executed = targets, 0 extra and 0 missing; report `ignoreStatic` is false for B and C and true for A; concurrency 4. Phase B survivors all completed 2,619 tests; kills 342 to 2,600.
  - Projection arithmetic spot-checked (front 23,125 × 882 s × 0.782 / 3600 + 6.5 = 4,439 h; translate A 14,686 × 35.5 s = 144.8 h). The committed config has `IGNORE_STATIC = [translate]` and concurrency 4, as assumed.
- §9 step 3 (independent probes):
  - **Reversed mutant, applied statically by hand** (`scope.ts:114`, `String(p.id) === id` → `true`; `npx vitest run packages/translate`, load 10.4) → exit 1, 4 failed: `backward-mode.test.ts` "rows 1-4 and 8 …", "post-state on the throw path …", "rows 23-27 and 28 …" and "rows 30 and 32 (review): mutated parameters not first and not adjacent …", plus the `oracle-post-state.test.ts` suite. All are Lean-compiling tests, which `stryker.config.vitest.mjs` skips (TSL_LEAN_PROBE=skip / SPAWNING_TESTS).
  - Phase B survivor `lean-tokens.ts:206` (`"then"` → `""`), statically → only `lean-reserved-names.test.ts` "the committed token table equals the pinned toolchain's" fails. This is consistent with the README (the generator test is not a Stryker test).
  - The unmodified translate suite (load 6.9) failed `oracle.test.ts` and `nested-option.test.ts` (spawning, 11.7 s); both passed in the two later full-package runs (load 10.4 and 11.4): load flakes (§11.10).
  - Method-script mutations (scratch copies; killed = a committed output differs): R1 Phase C detected share from the sample only → projection differs, killed; R2 kHigh from the Phase C sample → killed; R3 per-package fixed cost dropped → killed; R6 mutant-phase wall from dry-run start → runs and projection differ, killed. Three survivors, each equivalent on the recorded inputs: R4 hybrid as `covered > 1` (no executed static mutant has exactly 1 covering test); R5 reversal predicate ignoring hit-limit Timeouts (no Timeout in any run); R7 `<= 7` → `< 7` (no wall-day figure equals 7).
- §9 step 4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (645 valid, stale-tracker warning by design on a branch).
- Findings (fix, then back to review):
  - [ ] **F1. The mutant is misdescribed.** README "Why it is a false kill" says line 114 decides parenthesisation (`/\s/.test(t) ? "(t)" : t`); that expression is line 115. Key `scope.ts:114:49-114:68 ConditionalExpression "true"` is `String(p.id) === id` inside `fn.params.find(...)`: the mutant takes every mutated parameter's post-state type from the **first** parameter. Rewrite the explanation (what the mutant does, and why the in-process text assertions miss it: no in-process backward-mode assertion distinguishes the post-state types of a non-first mutated parameter whose type differs from the first one's). Keep the collection-time vs in-test mechanism of the Phase A kill if it still holds for the corrected mutant.
  - [ ] **F2. "Nothing in the suite notices it, so it is a real survivor" is false for the repository's suite.** Applied statically, it is killed by the Lean-compiling tests above (`backward-mode.test.ts` "rows 30 and 32 …" and 3 more; `oracle-post-state.test.ts`). It survives only **Stryker's in-process test set**, which by design reports Lean-only kills as survivors (`stryker.config.vitest.mjs` header). Say so in the README (and in the "About 50 false kills" sentence: these are Phase A kills that the in-process set cannot confirm under static activation, not mutants that no repository test detects). Also say so in the handoff's "Reversed Phase A kills" line. reversals.json needs no change (it is measured data).
  - [ ] F3 (optional, consistency): wherever "real survivors" is used for Phase B, say "survivors of Stryker's in-process test set" (the reviewer probe on `"then"` agrees that only the generator test kills it).
- Next review: steps 1 to 4 for the new diff (text only), then the pre-merge gate and `train: ready`.
- baseline-only: n/a (no full gate run; changes requested before §9 step 5).

### 2026-12-11T21:00Z · wf45-impl-T-P2-99 · in-progress → review
- Did (text only; no figure, JSON or method script changed):
  - **F1:** README "Phase A kills reversed by Phase C": the explanation is rewritten. The mutant (`scope.ts:114:49-114:68`, `String(p.id) === id` → `true` inside `fn.params.find(...)`) makes every mutated parameter's post-state type the **first** parameter's type; line 115 (parenthesisation) is untouched. The collection-time vs in-test mechanism still holds for this mutant: Phase A mutates only the in-test translation of "is deterministic"; Phase C mutates both, so they agree, and no in-process test checks the post-state type of a non-first mutated parameter whose type differs from the first.
  - **F2:** README states that the mutant is not a survivor of the repository's suite (killed by 4 Lean-compiling `backward-mode.test.ts` tests and the `oracle-post-state.test.ts` suite) and survives only Stryker's in-process set, which by design reports Lean-only kills as survivors (`stryker.config.vitest.mjs` header). The "about 50" sentence now says "about 50 reversals: Phase A kills that the in-process set cannot confirm under static activation", not mutants no repository test detects. The "Result in one paragraph" sentence no longer calls it a false kill. The earlier handoff's "Reversed Phase A kills" line carries an italic correction note. reversals.json unchanged.
  - **F3:** README Phase B bullet and the earlier handoff's Deviation 6 now say "survivors of Stryker's in-process test set" instead of "real survivors".
- Evidence for F1/F2 (my own re-run, load 13.3; mutant applied by `sed` to `scope.ts:114`, file restored from a copy afterwards, `git status --short packages` empty):
  - `npx vitest run packages/translate/test/backward-mode.test.ts packages/translate/test/oracle-post-state.test.ts` → exit 1, 4 failed | 31 passed | 5 skipped: the four `backward-mode.test.ts` "translation agrees with Node in the real Lean compiler" tests named above, and the `oracle-post-state.test.ts` suite (its `leanBuild` status ≠ 0). "is deterministic" passes (static activation).
  - `TSL_LEAN_PROBE=skip npx vitest run packages/translate/test/backward-mode.test.ts` (the mutation config's env) → exit 0, 27 passed | 5 skipped. `LEAN_PROBE_ONLY_TESTS` (stryker.config.vitest.mjs) includes `backward-mode.test.ts` and not `oracle-post-state.test.ts` (excluded as spawning).
- Acceptance: unchanged from the previous entry (ticks stand; the edits are explanatory text). `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' | wc -c` → 0. `pnpm check` → deferred to §9 step 5.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (645 tasks valid, stale-tracker warning only, by design on a branch). No generator output can change; the five JSON figures are unchanged (`git diff --quiet`).
- Pre-review gate: no `packages/<pkg>/` file in the diff, no check-step input changed.
- Implementer mutations: none new (no guard, branch or fallback added; text only).
- Open: none.

### 2026-12-11T21:30Z · wf45-rev-T-P2-99 · review → review (approved (train))
- Verdict: **approved (train)**. F1, F2 and F3 are fixed; the fix is text-only (README and this file); the JSON figures and `method/` are byte-identical to the tree of the previous review (`git diff --quiet` from before that review's commit to HEAD over `*.json` and `method/` → identical).
- §9 step 1: rebased onto `main` (8 → 5 commits replayed cleanly, head 2b4dc982 before this entry). `git diff --name-only main...HEAD`: only `.reports/tsl/mutation-pilot/**` plus the own task file (within touches). Tracker diff: empty. `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src' | wc -c` → 0. Deviations: the in-place corrections of the earlier handoff lines are marked with italic notes and listed in the new entry. Accepted, because they correct factual errors and do not rewrite history silently.
- §9 step 2 / finding-specific checks: README text compared against `packages/translate/src/scope.ts:113-116` (line 114 = the `fn.params.find((p) => String(p.id) === id)` lookup; line 115 = the parenthesisation) and `backward-mode.test.ts:21` (`const translation = translate([MODULE])` at module scope) and `:154-155` ("is deterministic"). The F1 description is accurate. `stryker.config.vitest.mjs` keeps the Lean-probe-only files with `TSL_LEAN_PROBE=skip` and excludes the other spawning files, as the F2 text says.
- §9 step 3 probe (reviewer's own, load 9.1): mutant applied by `sed` to `scope.ts:114` (`String(p.id) === id` → `true`), restored from a copy afterwards (`git status --short packages` empty):
  - `npx vitest run packages/translate/test/backward-mode.test.ts packages/translate/test/oracle-post-state.test.ts` → 2 files failed, 4 failed | 31 passed | 5 skipped: the four "real Lean compiler" tests named in the README and the `oracle-post-state.test.ts` suite.
  - `TSL_LEAN_PROBE=skip npx vitest run packages/translate/test/backward-mode.test.ts` → passed, 27 passed | 5 skipped. This matches the README.
- §9 step 4 cheap gates (rebased tree, load 8.8): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 647 tasks valid (stale-tracker warning only, by design on a branch); `check-lean-seam`, `check-extract-callers`, `check-translate-imports` → 0 each; `npx vitest run tests/test-tree-purity.test.ts packages/cli/test/lean-toolchain.test.ts tests/vitest-projects.test.ts` → 3 files, 81 passed.
- §9 step 5 pre-merge gate: no `packages/<pkg>/` file in the diff (no package suite), and no check-step reads `.reports/tsl/mutation-pilot/` (no check-step input changes). R4: the task lists no regenerated artifact, so there is nothing to regenerate. This is not a solo exception (no §7 (a)/(b) path; priority normal; not an exit task). So the full gate is the train's.
- Mutations: the method-script probes R1 to R7 from the previous review stand (the scripts are unchanged). This round's finding-specific probe is the static application above. No new guard to mutate (text only).
- baseline-only: n/a (no full gate run by the reviewer; the merge train runs it).
- full gate: pending (merge train §9.1)
train: ready

### 2026-12-11T20:20Z · wf45-train-1 · review → done
- full gate: train wf45-train-1, `pnpm check` exit 0 ("run-check: all steps passed"; Test Files 1 failed | 463 passed (464), Tests 3 failed | 15452 passed (15455); the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILURE tests). baseline-only: yes. Load at start 8.69, at end 15.40.
- Train: wf45-train-1 carried T-P2-99 alone; stack top 3017295b (detached worktree at `main` da5c014b, fast-forward, no conflict). R4: no regenerated artifact listed, nothing regenerated.
- Main moved during the gate (da5c014b → 1da043c6, plan-only: `.tasks/epics/BLT/tasks/T-BLT-EXIT-blt-exit.md` and `.tasks/TRACKER.md`; no package the train touches). Rebased the branch onto 1da043c6 (6 commits, clean) and re-ran what it can affect: `node scripts/check-plan.mjs` → exit 0, 647 tasks valid (stale-tracker warning only, by design on a branch); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. The full-gated tree differs from the rebased tree only by that plan commit.
- "`pnpm check` exits 0" ticked from this run; status done.
