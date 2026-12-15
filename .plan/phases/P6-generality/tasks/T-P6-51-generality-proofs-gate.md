---
id: T-P6-51
title: "The generality proof libraries are gated: a check-step re-runs `verify --project --proofs` for each D-13 library with a proof library"
phase: P6
lane: evidence
status: done
owner: wf80-impl-T-P6-51
claimed_at: 2026-12-15T02:05:11Z
size: S
priority: normal
depends_on: [T-P6-03a]
human_gate: null
touches:
  - "scripts/check-steps/89-generality-proofs.mjs"
  - "tests/generality-proofs-step.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-E1]
adrs: []
evidence: []
ccr: CCR-EL-310
---

# T-P6-51 — The generality proof libraries are gated

> **Status:** `todo` · **Size:** S · **Lane:** evidence · **Priority:** normal
> **Depends on:** [T-P6-03a](T-P6-03a-generality-proofs-a.md)
> **Filed by:** T-P6-03a (wf79-impl-T-P6-03a, 2026-12-15).

## Goal

`pnpm check` fails when a generality proof library stops checking: a check-step runs, for every `proof/TsLeanProofs/Generality/<X>/` that holds a library, `pnpm -s ts-lean verify --project <its D-13 tsconfig> --proofs <Lib> --proof-dir proof/TsLeanProofs/Generality/<X> --gate` and requires verdict `pass` with the theorems step `pass` and every theorem PROVEN.

## Why

T-P6-03a's proofs (`proof/TsLeanProofs/Generality/A/SemverProofs.lean`, about `TsLeanProject.Semver.Shared.compareNumber`/`compareIdentifier`) import the generated project namespace, so they are not part of the `TsLeanProofs` library check-step 76 builds; nothing in `pnpm check` rebuilds them. A translator change that alters the emitted `compareIdentifier` (T-P6-03a's mutants M1/M3 show the characterization `compareIdentifier_eq` breaks on any such change) would go unnoticed until T-P6-EXIT re-measures.

## Instructions

1. Add the check-step (append-only class, PROTOCOL §8); map each `Generality/<X>` to its fixture tsconfig in one table in the step.
2. Keep it under the step's time budget: one verify per library, its workspace under `.tmp/`.

## Acceptance criteria

- [x] the step passes on `main` with T-P6-03a's library, and fails (exit ≠ 0, naming the theorem) on a probe copy where one proof is broken — `tests/generality-proofs-step.test.ts`
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- New properties (T-P6-03a/b/c).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T13:55Z · wf80-impl-T-P6-51 · in-progress → review
- Context: the orchestrator's "changes requested" prompt carried no code finding (the branch had no commit; its two items were scope and the D-16 rule). Worked the task from the existing claim (573098b9b); no Stryker-class process started (D-16).
- Did: `scripts/check-steps/89-generality-proofs.mjs` (append-only class, §8): table `LIBRARIES` maps `Generality/A` → `SemverProofs` over `fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json`; one `node --experimental-strip-types packages/cli/src/main.ts verify --project <tsconfig> --proofs <Lib> --proof-dir <dir> --report .tmp/check-89-generality-proofs/<X>/report.json --gate` per library (workspace next to the report, removed on pass, kept on failure); fails unless exit 0, verdict pass, `theorems` step pass, ≥ 1 theorem and every theorem PROVEN, and names each theorem a step failure blames (verify's failures carry `theorem`). Discovery fails closed: a dir with a top-level `.lean` and no row, a row whose `<Lib>.lean` or dir is missing, a stray top-level `.lean` beside the library. `tests/generality-proofs-step.test.ts` (22 tests; SPAWNING_TESTS entry added, membership-only hunk, §8).
- Scope amendment (§6.3): `spec/process/definitions-of-done.md` (merge-gate row 53) and `spec/README.md` (Change History) — check-step 11 (`check-dod-table`) requires a DoD row for every check-step module (`check-dod-table: check-step 89-generality-proofs.mjs has no DoD merge-gate row` without it). Both are append-only (§8). CCR-EL-310 reserved and touches amended in plan commit ec02bf6cc on `main` under the lock (the claim commit had `ccr: null`); EL-PROC-02 rev 1.119, spec/README rev 1.310.
- Acceptance:
  - step passes on main / fails naming the theorem on a broken probe: `npx vitest run tests/generality-proofs-step.test.ts` → 22 passed (real verify on the committed library: pass, 27 theorems PROVEN; probe copy with `compareNumber_refl`'s statement changed to `pure (JsNum.int 1)`: status 1, lines `build fails in theorem compareNumber_refl: Tactic rfl failed…` and `verdict fail, expected pass`)
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 89-generality-proofs` → exit 0, `A (SemverProofs, …): pass, 27 theorems PROVEN`, 26.2 s
  - `pnpm check` exits 0: §7 exception (a) (diff touches `scripts/**`), implementer full run once on dfaeed8cb (base ec02bf6cc) → exit 0, `run-check: all steps passed`; vitest 3 failed | 16554 passed, the 3 failures the known `evaluate-decision.differential` KNOWN-FAILUREs; STEP 89-generality-proofs 21755 ms; baseline-only: yes. Left unticked for the reviewer's solo run (§9 step 5).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (710 tasks valid, stale-tracker warning only, by design on a branch); spec: `check-registries` 0, `check-links` 0, `check-ccr` 0 (306 registered, 306 cited); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 11-dod-table` → ok; `npx vitest run tests/generality-proofs-step.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts tests/run-check.test.ts tests/check-plan.test.ts` → 5 files, 246 passed. No package under `packages/` changed (no package suite owed); no generator output changes.
- Mutations (each applied alone to the step, `npx vitest run tests/generality-proofs-step.test.ts -t <non-spawning suites>`; all killed):
  - M1 no-row problem removed → "a directory with a library but no table row is a problem"
  - M2 missing-lib check off → "a row whose library file is missing is a problem"
  - M3 stray check off → "a stray top-level .lean beside the library is a problem"
  - M4 stale-row check off → "a row whose directory is gone is a problem"
  - M5 no-lean-dir skip removed → "a directory without a top-level .lean holds no library and is ignored"
  - M6 verdict check off → "fails on a verdict other than pass"
  - M7 theorems-step check off → "fails when the theorems step did not pass or is missing"
  - M8 blamed theorems dropped → "names each theorem a step failure blames, once"
  - M9 zero-theorem check off → "fails on a report with no theorem"
  - M10 UNPROVEN check off → "fails on an UNPROVEN theorem, naming it"
  - M11 exit-status check off → "fails on a non-zero verify exit even with a passing report"
  - M12 exit-0-no-report check off → "fails on exit 0 with no report"
  - M13 final status always 0 → the three injected-failure run tests
  - M14 plan problems return 0 → "run returns 1 on a plan problem without spawning anything"
  - M15 no library returns 1 → "passes with no library at all"
  - M16 non-object report accepted → "rejects a non-object report"
  - M17 `--gate` dropped → "runs one verify per library with … --gate"
  - Not mutated as a survivor candidate: the dedupe guard `if (!blamed.has(key))` — removing it re-sets the same key, so the output differs only in which message of one (step, theorem) pair is kept; equivalent for the gate's verdict.
- Evidence: none committed (the step writes only under `.tmp/`).
- Open: none. Next: T-P6-03b/c add a `LIBRARIES` row with their first proof library (the step fails closed until they do).

### 2026-12-15T14:45Z · wf80-rev-T-P6-51 · review → done
- Verdict: **approved (solo, §7 exception (a): the diff touches `scripts/**`)**; train: solo. Reviewer is a different agent from the implementer (wf80-impl-T-P6-51).
- Step 1 (diff): rebased onto `main` twice (main moved: T-P6-09 train, then T-P2-156 + the §14 protocol commit 9cd68c223); clean, no conflict. `git diff --stat main...HEAD`: the step, its test, the task file, `spec/process/definitions-of-done.md` (row 53, rev 1.119), `spec/README.md` (CCR-EL-310, rev 1.310), and one `SPAWNING_TESTS` entry in `vitest.config.ts` (membership-only, §8). All inside `touches`; tracker diff vs main empty. Deviations judged: (1) the DoD/spec scope amendment is required — `check-dod-table` (step 11) demands a merge-gate row per check-step module; both files append-only; accepted. (2) CCR-EL-310 reserved in plan commit ec02bf6cc on main, unique (`grep '^ccr: CCR-EL-310'` → this task only), check-ccr 0; accepted. (3) no second claim: correct, the task was not `todo`. (4) acceptance "pnpm check" left to the reviewer: correct for the solo case. Out of scope respected (no new properties).
- Step 2 (acceptance, on the rebased tree 1bf10119a):
  - `npx vitest run tests/generality-proofs-step.test.ts` → 22 passed (real verify pass; probe copy of `compareNumber_refl` → "build fails in theorem compareNumber_refl", "verdict fail, expected pass")
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 89-generality-proofs` → all steps passed, `A (SemverProofs, …): pass, 27 theorems PROVEN`, ~19 s
- Step 3 (independent probes at the public interface `run()` on probe copies of `Generality/A`): `sorry` in `compareNumber_refl` → status 1, names `SemverProofs.compareNumber_refl` UNPROVEN and the audit's `sorryAx`; `axiom cheat : False` added → status 1 (audit: forbidden token "axiom" in `cheat`; note the theorems step still passes, the verdict and verify's exit catch it); stray `Extra.lean` beside the library → status 1, named; unlisted `B/X.lean` → status 1, "has no row in LIBRARIES".
- Step 3 (reviewer mutations of the step, each alone, whole test file): R2 exit-0-no-report check off → killed ("fails on exit 0 with no report"); R3 blamed theorems dropped → killed (judge test + real probe test); R4 `--gate` dropped → killed; R5 stray check off → killed; R6 theorems step `skipped` accepted → killed; R7 non-zero exit not reported → killed; R8 non-object report accepted → killed; R9 stale-row check off → killed. Survivors, both judged equivalent: R1 the pre-verify `rmSync(work)` removed — verify itself removes stale TSIR (`staleTsirFiles`) and no-longer-generated Lean files (`writeLeanTree(...).removed`) in a reused workspace, and a stale report can only be a failing one (a pass removes the work dir), so the gate's outcome does not change; R10 `--proof-dir` passed absolute instead of root-relative — verify resolves it either way.
- Step 4 (cheap gates): `pnpm install --offline --frozen-lockfile` 0; `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (710 tasks valid, stale-tracker warning only, by design on a branch); `check-registries` 0, `check-links` 0, `check-ccr` 0; `--step 11-dod-table` passed; `npx vitest run tests/generality-proofs-step.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts tests/run-check.test.ts tests/check-plan.test.ts` → 5 files, 246 passed. No package under `packages/` changed; no regenerated artifact listed (R4: nothing to regenerate).
- Step 5 (full gate, once, solo, on 1bf10119a = rebased onto 9cd68c223; load 13.1 at start): `pnpm check` → exit 0, `run-check: all steps passed`; vitest 3 failed | 16619 passed (517 files), the 3 failures the known `evaluate-decision.differential` KNOWN-FAILUREs; `89-generality-proofs` 19071 ms ok. baseline-only: yes.
- full gate: solo, pnpm check exit 0 (baseline-only).

