---
id: T-P2-16
title: "Mutation-testing gate for tsir, front and translate"
phase: P2
lane: translate
status: review
owner: wf19-impl-T-P2-16
claimed_at: 2026-12-01T05:01:09Z
size: M
priority: normal
depends_on: [T-P2-06, T-M0-16]
human_gate: null
touches:
  - "package.json"
  - "pnpm-lock.yaml"
  - "stryker.config.*"
  - "scripts/check-steps/65-mutation.mjs"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
  - "tests/mutation-gate.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-260
---

# T-P2-16 — Mutation-testing gate for tsir, front and translate

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-06](T-P2-06-emit-functions.md), [T-M0-16](../../M0-stabilize/tasks/T-M0-16-planned-gates.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Stryker runs per package with a mutation score ≥ 80 (the repo's planned DoD gate, triggered by the first src packages), as a step or a documented nightly gate if it's too slow for `pnpm check`.

## Why

The DoD planned gate '13+ stryker per package ≥ 80' is triggered by these packages (review I6; T-M0-16).

## Read first

- `spec/process/definitions-of-done.md` › Planned gates

## Deliverables

- the config + step/nightly + DoD row + CCR

## Instructions

1. Measure the runtime first. Over 5 min → nightly (T-P4-08) plus a PR-scoped incremental run.

## Acceptance criteria

- [x] scores measured and reported; >= 80 moved to T-P2-63/64/65 (owner decision 2026-12-01, 5f24b53a)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T06:15Z · wf19-impl-T-P2-16 · in-progress → blocked
- Did: the mutation gate's mechanics, test-first where testable.
  - `@stryker-mutator/core` + `@stryker-mutator/vitest-runner` 10.1.1 (root devDependencies; resolved with `pnpm add -D -w --prefer-offline`, every tarball was already in the store, but `--offline` alone failed on missing metadata for `z3-solver`; `pnpm install --offline --frozen-lockfile` passes on the new lockfile).
  - `stryker.config.mjs`: one package per run (`TSL_STRYKER_PACKAGE=tsir|front|translate`), `TSL_STRYKER_MUTATE` narrows to files, break threshold 80, reports under `.reports/tmp/stryker/<pkg>/` (gitignored). `disableTypeChecks: false` (Stryker's `@ts-nocheck` insertion rewrote the front-end's TypeScript fixtures), `ignorePatterns` keeps `.lake` and scratch out of the sandbox, `dryRunTimeoutMinutes: 30` (front's instrumented suite exceeded the 5 min default).
  - `stryker.config.vitest.mjs`: the repo's `vitest.config.ts` is a projects config and Stryker's `vitest.dir` does not narrow it (a tsir run executed front tests), so this is one flat project over `packages/<pkg>/test/**`, SPAWNING_TESTS excluded, unit timeouts.
  - `stryker.config.skip.json`: 6 tests that read a package's own source text (instrumented in the sandbox, so they fail the dry run and cannot tell mutants apart) are left out of the mutation run only, by full name; derived by iterating the dry run until it passes.
  - `stryker.config.gate.mjs` (pure rules, no process) + `scripts/check-steps/65-mutation.mjs`: unset = consistency check only (seconds, in `pnpm check`); `TSL_MUTATION=pr` = Stryker on the measured sources changed since `TSL_MUTATION_BASE` (default `main`); `TSL_MUTATION=nightly` = every package (for T-P4-08).
  - DoD merge-gate 45 (the planned reservation, now **Implemented**), EL-PROC-02 1.110, spec/README 1.260, CCR-EL-260.
  - §6.3 scope amendment: `tests/mutation-gate.test.ts` added to `touches` (a new file; the pure rules live in `stryker.config.gate.mjs` so the test reaches no child-process API and needs no SPAWNING_TESTS entry).
- Runtime measured (Instruction 1), load 9-44 during the runs:
  - dry runs: tsir 7,737 mutants, initial suite 16 s (1,824 tests); front 25,211 mutants, suite > 5 min instrumented (timed out at the default); translate 13,609 mutants, suite 69 s (404 in-process tests).
  - full tsir run: 54 min of mutation testing at concurrency 4. Far over 5 min, hence nightly + PR-scoped (the Instruction's branch).
- **Blocker (PROTOCOL §10, the plan is wrong about the score):** acceptance "scores ≥ 80 for the three packages" does not hold. Full tsir run: Killed 4,864, Timeout 20, Survived 2,228, NoCoverage 463, RuntimeError 162 → **mutation score 64.48 %** (covered 68.67 %). Worst files (killed / survived / no-cov / score): `builtins/catalogue.ts` 419/740/8 35.9 %; `builtins/forms.ts` 826/484/221 54.0 %; `value.ts` 1493/268/105 80.0 %; `flows.ts` 664/82/94 79.0 %; `builtins/es/typed-arrays.ts` 18/126/0 12.5 %; `schema.ts` 436/87/8 82.1 %; `builtins/es/object.ts` 16/56/0; `builtins/es/members.ts` 19/51/0. Most survivors are string/array literal mutants in the built-in catalogue data rows. front and translate were not run in full (projected several hours each on the shared machine); nothing suggests they are higher (translate's Lean-probe tests are spawning and therefore outside the mutation run).
  Raising the scores needs new tests in `packages/{tsir,front,translate}/test/**`, outside this task's touches and far beyond size M; lowering the 80 or excluding the catalogue data from `mutate` would weaken a DoD gate (§11.4) and is a plan/owner decision.
  - Proposed correction: (1) file one task per package "raise the Stryker mutation score of @ts-lean/<pkg> to ≥ 80" (tsir first; the report above lists the files); (2) decide whether the built-in catalogue data modules (`packages/tsir/src/builtins/**` rows) are measured by mutation or by their own table tests (a scope decision for DoD 45); (3) then re-open this task, or land the mechanics now with acceptance 1 moved to those tasks.
  - Unblocking condition: the owner/orchestrator chooses (1)-(3); the mechanics on this branch are ready to land either way.
- Acceptance:
  - [ ] scores ≥ 80 (report): NOT MET — tsir 64.48 % (`TSL_STRYKER_PACKAGE=tsir npx stryker run stryker.config.mjs` → exit 1, report `.reports/tmp/stryker/tsir/mutation.json`); front/translate not measured.
  - [ ] `pnpm check` exits 0: not run (task blocked before review; §7 exception (a) applies when it moves to review, since the diff touches `scripts/**`, `package.json`, `pnpm-lock.yaml`).
- Gates run:
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (warnings: stale trackers on the branch by design; V9 overlap with T-P6-26 on spec/README.md, the append-only Change History cell).
  - `npx vitest run tests/mutation-gate.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts` → 3 files, 23 tests passed.
  - check-steps one at a time: `11-dod-table` → 0 (44 rows, 31 modules agree); `65-mutation` → 0 (consistent).
  - spec: `node spec/scripts/check-registries.mjs` → 0; `check-links.mjs` → 0 (192 links); `check-ccr.mjs` → 0.
  - `TSL_MUTATION=bogus` → exit 2; `TSL_MUTATION=pr` on this branch → "no source … changed", exit 0; a skip list with only `tsir` → exit 1; narrowed run `TSL_STRYKER_MUTATE=packages/tsir/src/version.ts` → 24 mutants, score 70.83, "under breaking threshold 80", exit 1 (the break works).
- Implementer mutations (each in `stryker.config.gate.mjs`, `npx vitest run tests/mutation-gate.test.ts`):
  - drop the `.d.ts` exclusion → "the PR-scoped run mutates only existing TypeScript sources…"
  - drop the measured-package filter → same test
  - drop the `exists` filter → same test
  - key-set check → `if (false)` → "rejects a skip list that does not list exactly the measured packages"
  - array check → `if (false)` → "rejects a package entry that is not an array of names"
  - drop the JSON-escaped spelling → "the committed skip list is consistent…" + "accepts a skip list whose names occur…"
  - missing-name check → `if (false)` → "rejects a skipped name that no test of that package defines"
  - drop the missing-file return → "rejects a missing or unparsable skip list"
  - leaf = whole name → three tests fail
  - 65-mutation.mjs mode guards (invalid mode, empty `pr` diff) are not unit-tested (the module starts processes); shown by the manual runs above.
- Open: the blocker above. No tracker edits on the branch; `git diff --stat main...HEAD` is inside touches (+ the amended test file).

### 2026-12-01T07:20Z · wf19-impl-T-P2-16 · blocked → review
- Unblocked by the owner decision of 2026-12-01 (plan commit 5f24b53a): land the gate mechanics now; the acceptance "scores ≥ 80 for the three packages" moves to T-P2-63 (tsir), T-P2-64 (front), T-P2-65 (translate). The 80 threshold, the mutate set and the skip list are unchanged. Continuation by the same owner (no re-claim; owner/claimed_at kept).
- Did:
  - rebased onto main (5f24b53a); the only conflict was the append-only Change History cell of `spec/README.md` (T-P6-25/T-P6-26 landed 1.260 and 1.261): both entries kept, mine prepended as 1.262 (CCR-EL-260, reserved at claim; reservations are order-free, §8).
  - DoD merge-gate 45 row, planned-gates row and EL-PROC-02 1.110 Change History, and the spec/README 1.262 entry now say: the score gate is enforced per PR on the changed measured sources (`TSL_MUTATION=pr`) and nightly on every package (`TSL_MUTATION=nightly`, T-P4-08); the whole-package scores are below 80 today (tsir 64.48 %, 2026-12-01); the per-package ≥ 80 targets are tracked by T-P2-63/64/65. No text claims 80 is met.
  - `scripts/check-steps/65-mutation.mjs` header comment aligned with that wording (comment only, no logic change).
  - acceptance 1 replaced per the owner decision.
- Acceptance:
  - [x] scores measured and reported; >= 80 moved to T-P2-63/64/65 (owner decision 2026-12-01, 5f24b53a): tsir full run 64.48 % (Killed 4,864, Timeout 20, Survived 2,228, NoCoverage 463, RuntimeError 162; report `.reports/tmp/stryker/tsir/mutation.json`, previous entry); front and translate dry runs measured (25,211 / 13,609 mutants), their full scores are T-P2-64/65's.
  - [ ] `pnpm check` exits 0: the reviewer's line. §7 exception (a) applies (diff touches `scripts/**`, `package.json`, `pnpm-lock.yaml`), so the implementer ran it once: `TMPDIR=$PWD/.tmp pnpm check` on 7a6b30c6 → exit 0, "run-check: all steps passed"; vitest 342 files, 12,400 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; `11-dod-table` ok, `65-mutation` ok. baseline-only: yes. Load 14-18 during the run.
- Gates run (after the rebase):
  - `npx vitest run tests/mutation-gate.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts` → 3 files, 23 passed.
  - check-steps one at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`): `11-dod-table` → 0 (44 rows, 31 modules agree, 5 planned reservations); `65-mutation` → 0 (consistent); `TSL_MUTATION=bogus` → exit 2.
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (579 tasks valid; warning: stale tracker on the branch by design).
  - spec: `check-registries.mjs` → 0 (5 registries); `check-links.mjs` → 0 (196 links); `check-ccr.mjs` → 0 (258 registered, 258 cited).
  - pre-review gate: no `packages/<pkg>/` in the diff, so no package suite applies; the check-steps whose input the diff changes are 11 and 65 (above).
- Implementer mutations: no new guard, branch, refusal or fallback in this round (spec text and a comment); the gate-rule mutations of the previous entry stand (the tests are unchanged and pass).
- Open: none. The reviewer merges **solo** (§9.1 solo exception (a): the diff matches §7 exception (a)), not via the train. `git diff --name-only main...HEAD` is inside touches; no tracker edits on the branch.
