---
id: T-P2-16
title: "Mutation-testing gate for tsir, front and translate"
phase: P2
lane: translate
status: done
owner: wf21-impl-T-P2-16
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
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (reviewer solo run 2026-12-01 on 2e817555: only failures the 3 KNOWN-FAILURE tests plus one main-only failure from plan commit 5e78cd26, see the reviewer entry)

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

### 2026-12-01T07:55Z · wf21-rev-T-P2-16 · review → in-progress (changes requested)
- Reviewed a376436a (merge-base 5f24b53a) against Deliverables, §7, the owner decision 5f24b53a and T-P2-63/64/65. Solo review (§7 exception (a): `scripts/**`, `package.json`, `pnpm-lock.yaml`); no full check run because the outcome is not approve.
- Re-run (all green): `pnpm install --offline --frozen-lockfile` → 0; `npx vitest run tests/mutation-gate.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts` → 3 files, 23 passed; check-steps one at a time: `11-dod-table` → 0 (44 rows, 31 modules), `65-mutation` → 0 (consistent), `TSL_MUTATION=bogus` → 2, `TSL_MUTATION=pr` → 0 (nothing changed); `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan` → 0 (stale-tracker warning only); `check-registries`/`check-links`/`check-ccr` → 0; tracker diff on the branch empty; `git diff --stat main...HEAD` inside touches.
- Probes: narrowed run `TSL_STRYKER_PACKAGE=tsir TSL_STRYKER_MUTATE=packages/tsir/src/version.ts npx stryker run stryker.config.mjs` → 24 mutants, 70.83, "under breaking threshold 80", exit 1, 7 s (dry run passes with the skip pattern; break works). PR/nightly glue with a fake `npx` on PATH: `TSL_MUTATION=pr TSL_MUTATION_BASE=40ad89d5` → one run, pkg=front, mutate=packages/front/src/types.ts, break=80; `TSL_MUTATION=nightly` → three runs, a failing package makes the step exit 1.
- Reviewer mutations of `stryker.config.gate.mjs` (`npx vitest run tests/mutation-gate.test.ts`): non-recursive scan, drop `names === undefined` skip, drop `continue` after the array check, drop the element type check, SOURCE accepting `test/`, leaf = first segment, drop the key-set failure, drop the escaped spelling, group keeps the last file only, skip-list key renamed in the committed data → all KILLED. Survivors: `entry.name.endsWith(".test.ts")` → `true`; a truncated committed skip name (`…still exists` → `…still exist`) → passes the test and the step (finding 3).
- Findings:
  - [ ] **1 (blocking, false normative claim).** DoD merge-gate row 45, the planned-gates row, EL-PROC-02 1.110 Change History, the spec/README 1.262 CCR-EL-260 entry and the header of `scripts/check-steps/65-mutation.mjs` say the score gate "is enforced per PR on the changed sources (`TSL_MUTATION=pr`)". Nothing runs that mode: `.github/workflows/check.yml` runs plain `pnpm check` on `pull_request` (TSL_MUTATION unset → consistency check only), `scripts/run-check.mjs` and PROTOCOL §7/§9/§9.1 never set it (`grep -rn TSL_MUTATION` finds only this task's files), and the nightly mode depends on T-P4-08 (todo, human gate H-10). Today the ≥ 80 score is enforced nowhere, which is the kind of decorative gate `.harness/01-idea` warns against. Also, a pr-mode run would fail on most changed sources of these packages while they are below 80 (e.g. `builtins/catalogue.ts` 35.9 %), so wiring it in now would contradict the owner decision. Fix: reword all five sites to say what is true: the PR-scoped (`TSL_MUTATION=pr`) and nightly (`TSL_MUTATION=nightly`) modes exist; `pnpm check` and CI run only the consistency check; the nightly schedule is T-P4-08 (H-10); no gate runs the score per PR yet. Keep the T-P2-63/64/65 sentence. If per-PR enforcement is intended, file a task for it (§6 step 5, e.g. after T-P2-63/64/65) and cite it instead of claiming it. The planned-gates row should read as "mechanics implemented, score not yet enforced", not a plain **Implemented** that implies the ≥ 80 gate is live.
  - [ ] **2 (evidence).** Acceptance 1 cites `.reports/tmp/stryker/tsir/mutation.json` for the 64.48 % full run, but that file now holds the later narrowed `version.ts` run (24 mutants: Killed 17, Survived 7 → 70.83), so the cited report no longer supports the figure (copied to `.tmp/rev/impl-mutation.json` in this worktree). Correct the citation in the handoff, e.g. say that the report was overwritten and the figure comes from the run log. If the report is ever re-run, keep it at a distinct path.
  - [ ] **3 (consistency check weaker than the row says).** `consistencyFailures` matches the leaf by substring, and only the leaf, while `stryker.config.vitest.mjs` skips by exact full name (`^(?!(?:name)$)`). A truncated name, or a renamed describe block, passes the check and step 65, and the entry then skips nothing (Stryker's dry run fails, so the error is loud but late). Either match the leaf as a whole quoted title (`"leaf"`, `'leaf'` or `` `leaf` ``, with the escaped spelling) with a test for a truncated name, or narrow the row-45 sentence "each test it leaves out … still exists" to what is checked.
  - [ ] **4 (nit, test gap).** No test kills `entry.name.endsWith(".test.ts")` → `true`. Add a fixture non-test file (e.g. `packages/<pkg>/test/helpers.ts`) that contains a skipped name and assert that the name is still reported missing.
- After the fix: §9 steps 1–4 for the new diff, these findings' tests and mutations, then the solo full gate (§7 exception (a)) and the merge.
- baseline-only: n/a (no full run).

### 2026-12-01T08:10Z · wf21-impl-T-P2-16 · in-progress → review
- Continuation of wf19-impl-T-P2-16's claim by the wave-21 implementer (owner field updated; claimed_at kept). Rebased onto main af67086e (plan commits only, no conflict).
- Did (one item per review finding):
  - **1 (false normative claim) — fixed.** DoD merge-gate row 45, the Planned-gates row, EL-PROC-02 1.110 Change History, the spec/README 1.262 CCR-EL-260 entry and the header of `scripts/check-steps/65-mutation.mjs` now say: the step has a PR-scoped mode (`TSL_MUTATION=pr`) and a whole-package mode (`TSL_MUTATION=nightly`); `pnpm check` and CI (the `pull_request` job runs `pnpm check`) leave `TSL_MUTATION` unset and run only the consistency check; nothing gates the score yet: nightly is T-P4-08 (H-10), per-PR enforcement is T-P2-66, after T-P2-63/64/65. The T-P2-63/64/65 sentence is kept. The Planned-gates row reads **Mechanics implemented, score not yet enforced**. The step's success message now says "the score is not run here (TSL_MUTATION=pr or nightly runs Stryker)". Per-PR enforcement is intended (Instruction 1: "nightly (T-P4-08) plus a PR-scoped incremental run"), so it was filed per §6 step 5: plan commit af67086e on main, `T-P2-66` "Enforce the Stryker score gate per PR in CI" (depends on T-P2-16, T-P2-63/64/65; touches `.github/workflows/check.yml` + the two spec files); `check-plan --check-trackers` → 0 after the commit. T-P2-EXIT was not edited (whether it depends on T-P2-66 is the orchestrator's call).
  - **2 (evidence) — corrected.** The citation of `.reports/tmp/stryker/tsir/mutation.json` in the 06:15Z and 07:20Z entries for the 64.48 % figure is wrong now: that report was overwritten by the later narrowed `version.ts` run (24 mutants, Killed 17, Survived 7, 70.83 %; reviewer copy `.tmp/rev/impl-mutation.json`). The 64.48 % figure (Killed 4,864, Timeout 20, Survived 2,228, NoCoverage 463, RuntimeError 162) comes from the full run's console log (Stryker's final summary table), recorded in the 06:15Z entry; no report file backs it any more. Acceptance 1 stands on the owner decision 5f24b53a plus that log; T-P2-63 re-measures tsir with a kept report. Not re-run (54 min at concurrency 4 on a machine at load 17-28).
  - **3 (weak skip-list check) — fixed by matching, not by narrowing the row.** `consistencyFailures` (stryker.config.gate.mjs) now requires, for each skipped name `describe > … > test`, one `*.test.ts` file of that package that contains **every segment** as a **whole string literal**: `titleLiterals(title)` = double-quoted (`JSON.stringify`), single-quoted or template literal, each with its quote, backslashes (and `${` for a template) escaped. A truncated title, a renamed describe block, or segments split across files are now reported. Row 45 states exactly that, and what is not checked is in the function's doc comment (segment nesting order; that the literal is a describe/it title). Reviewer probe re-run: committed `…still exists` → `…still exist` → step 65 exit 1 ("tsir skips … which no test of packages/tsir/test defines"); `(T-CHK-16, C09.14) >` → `(T-CHK-16) >` (renamed describe) → exit 1; restored → exit 0.
  - **4 (test gap) — fixed.** New test "reads only test files: a helper that spells the name does not define the test" (fixture `packages/tsir/test/helpers.ts` and `notes.test.md` spelling the name → still reported missing). `fixtureRoot` takes extra files by path.
- Tests (`tests/mutation-gate.test.ts`, 12 tests, was 8): new "spells a title as a whole … literal, escaped", "rejects a truncated title", "rejects a renamed describe block, or a name whose segments are split across test files", "reads only test files"; "accepts …" now covers all three quote styles and a 3-level name; the existing fixtures wrap their `it` in the named `describe`.
- Implementer mutations (each in `stryker.config.gate.mjs`, `npx vitest run tests/mutation-gate.test.ts`; all KILLED):
  - `entry.name.endsWith(".test.ts")` → `true` → "reads only test files…"
  - leaf segment only (`[name.split(" > ").at(-1)]`) → "rejects a renamed describe block…"
  - `segments.every` → `segments.some` → "rejects a skipped name…", "rejects a truncated title…", "rejects a renamed describe block…"
  - one file → all test files joined → "rejects a renamed describe block… split across test files"
  - drop the double-quoted spelling → "the committed skip list is consistent…" + 3 more
  - drop the single-quoted spelling → "spells a title…", "accepts a skip list…"
  - drop the template spelling → "spells a title…", "accepts a skip list…"
  - no backslash escape → "spells a title…"
  - no quote escape → "spells a title…", "accepts a skip list…"
  - no `${` escape → "spells a title…"
  - bare unquoted title (substring match, the old behaviour) → "rejects a truncated title…" + "the committed skip list…"
  - the earlier key-set / array / missing-file mutations of the 06:15Z entry stand (those tests are unchanged and pass).
- Gates (on the rebased tree, load 17-28):
  - `npx vitest run tests/mutation-gate.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts` → 3 files, 27 passed.
  - check-steps one at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`): `11-dod-table` → 0 (44 rows, 31 modules agree, 5 planned reservations); `65-mutation` → 0 (consistent); `TSL_MUTATION=bogus` → exit 2.
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (580 tasks valid; warnings: stale tracker on the branch by design, active overlaps of other tasks, spec/README.md append-only cell).
  - spec: `check-registries.mjs` → 0 (5 registries); `check-links.mjs` → 0 (196 links); `check-ccr.mjs` → 0 (258 registered, 258 cited).
  - pre-review gate: no `packages/<pkg>/` in the diff, so no package suite applies; the check-steps whose input the diff changes are 11 and 65 (above). `stryker.config.skip.json`, `stryker.config.mjs` and `stryker.config.vitest.mjs` are unchanged in this round.
  - full `pnpm check`: not re-run. §7 exception (a) allows one implementer run, done on 7a6b30c6 (exit 0, baseline-only: yes); a second run is only for confirming the fix of a failure that run found, and it found none. This round changes `scripts/**` only in a comment and a log message. `pnpm check` exits 0: deferred to §9 step 5 (the reviewer's solo run, §9.1 solo exception (a)).
- Open: none. `git diff --name-only main...HEAD` is inside touches; no tracker edits on the branch.

### 2026-12-01T07:15Z · wf21-rev-T-P2-16 · review → done (approved, solo)
- Re-review of the fixes for findings 1-4 (9c5c012a). Solo per §9 step 5 / §9.1: the diff matches §7 exception (a) (`scripts/**`, `package.json`, `pnpm-lock.yaml`), so no train; `train: solo`.
- §9 step 1: diff inside touches (`stryker.config.*` glob covers the four config files); tracker diff on the branch empty; no `packages/<pkg>/` in the diff. Findings: **1** fixed: all five sites say the `pr`/`nightly` modes exist, `pnpm check` and CI run only the consistency check, nothing gates the score yet (T-P4-08 / H-10, T-P2-66 after T-P2-63/64/65); no "enforced per PR" left (`grep -rn "enforced per PR\|is enforced"` over the five files → nothing); T-P2-66 exists on main (todo, depends on T-P2-16 + T-P2-63/64/65, touches `.github/workflows/check.yml` + the two spec files). **2** fixed: the handoff states the report was overwritten and the figure comes from the run log. **3** fixed: whole-literal match of every segment in one `*.test.ts` file. **4** fixed: helper-file test.
- Deviations judged: owner change wf19 → wf21 as continuation (claimed_at kept): acceptable. T-P2-66 filed and T-P2-EXIT not edited: acceptable; whether T-P2-EXIT waits on T-P2-66 is the orchestrator's call (flagged in the return). Filing at load 27.9: a seconds-long plan commit, not a claim or check; noted. tsir full run not repeated: acceptable, the citation is corrected and T-P2-63 re-measures.
- §9 step 2/4 (worktree, before and after rebase): `pnpm install --offline --frozen-lockfile` → 0; `npx vitest run tests/mutation-gate.test.ts tests/vitest-projects.test.ts tests/check-dod-table.test.ts` → 3 files, 27 passed; check-steps one at a time: `11-dod-table` → 0 (44 rows, 31 modules, 5 planned), `65-mutation` → 0 (consistent), `TSL_MUTATION=bogus` → 2; `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-plan` → 0 (warnings only); `check-registries` / `check-links` / `check-ccr` → 0.
- §9 step 3 probes, committed skip list vs step 65 (each restored afterwards, step → 0 again): truncate the translate name (`…defined once and called once…` → `…called…`) → exit 1; rename a describe in the front name (`(T-CHK-04)` → `(T-CHK-4)`) → exit 1; rename the describe title in `packages/translate/test/funs.test.ts` ("the acceptance grep" → "…grep2") → exit 1.
- Reviewer mutations of `stryker.config.gate.mjs` (`npx vitest run tests/mutation-gate.test.ts`), independent of the implementer's list: `texts.some(defines)` → `texts.every(defines)` KILLED ("the committed skip list is consistent…"); segment separator `" > "` → `">"` KILLED; quote escape `replaceAll` → `replace` (first only) KILLED ("spells a title…"); double-quoted spelling unescaped (`"${title}"`) KILLED; `endsWith(".test.ts")` → `endsWith(".ts")` KILLED ("reads only test files…"); missing-name failure → `if (false)` KILLED. Survivors: none.
- Rebase: onto main b5f87671 (T-P3-09 merged): conflict in the append-only Change History cell of `spec/README.md`; both entries kept, T-P3-09's 1.262 (CCR-EL-263) stays, this task's CCR-EL-260 entry prepended and renumbered **1.263**, Revision 1.263 (§8). Spec checks re-run → 0. R4: no regenerated artifact listed; nothing to regenerate.
- §9 step 5, full gate once: `TMPDIR=$PWD/.tmp pnpm check` on 2e817555 (rebased on b5f87671), load 17-42 → exit 1, "run-check: FAILED"; 92 steps, all ok except `vitest`: 342 files, 4 failed | 12,408 passed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests plus `tests/check-plan.test.ts > PROTOCOL §8 and the exported lists > every concrete append-only path PROTOCOL §8 names is an APPEND_ONLY entry` (`vitest.config.ts: expected [ 'spec/README.md', …(14) ] to include 'vitest.config.ts'`). That failure is main's, not this task's: plan commit 5e78cd26 added `vitest.config.ts` (the SPAWNING_TESTS array) to the §8 append-only list without adding it to `APPEND_ONLY` in `scripts/check-plan.mjs`; `git diff main HEAD -- .plan/PROTOCOL.md scripts/check-plan.mjs tests/check-plan.test.ts vitest.config.ts` is empty, and the test fails alone, deterministically, on the branch tree (`-t "every concrete append-only path"`). Every check-step module, 49 up included, passed in the run (`65-mutation` ok, `11-dod-table` ok). baseline-only: **no** (3 KNOWN-FAILURE + 1 main-only failure from 5e78cd26, explained above; reported to the orchestrator; fixing it touches `scripts/check-plan.mjs`, outside this task).
- Main moved after the run (be4b4bd3, 57637f4d, 80a3e39d: plan commits, task files and trackers only): rebased (clean), re-ran `node scripts/check-plan.mjs` → 0 and `npx vitest run tests/check-plan.test.ts tests/mutation-gate.test.ts tests/check-dod-table.test.ts` → 207 passed, 1 failed (the same main-only test).
- Verdict: approved; train: solo (§7 exception (a)). status: done.
