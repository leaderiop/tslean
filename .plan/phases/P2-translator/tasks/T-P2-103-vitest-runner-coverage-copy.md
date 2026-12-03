---
id: T-P2-103
title: "Stryker vitest-runner per-file coverage-copy fix (upstream or pnpm patch) so that isolate:false is possible, with identical mutant statuses"
phase: P2
lane: process
status: review
owner: wf39-impl-T-P2-103
claimed_at: "2026-12-03T06:43:55Z"
size: M
priority: normal
depends_on: [T-P2-102]
human_gate: null
touches:
  - "patches/**"
  - "package.json"
  - "pnpm-lock.yaml"
  - "stryker.config.mjs"
  - "stryker.config.vitest.mjs"
  - ".reports/tsl/mutation-cost/coverage-copy-fix.md"
  - "tests/stryker-coverage-copy.test.ts"
  - "tests/stryker-lean-skip.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-103 — vitest-runner coverage-copy fix

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 13. **§7 exception (a):** the diff touches `package.json`, the lockfile and the stryker configs, so this is a solo merge with the implementer's one full check.

## Goal

`@stryker-mutator/vitest-runner` 10.1.1's per-file coverage copy no longer forces vitest isolation, through an upstream fix or, until it lands, a `pnpm patch`, so that `isolate: false` becomes possible, and the mutant statuses stay identical.

## Why

D-15 cuts cost at the root only where the profile justifies it (T-P2-102), and every such change must leave mutant statuses identical at the same commit.

## Read first

- T-P2-102's ranked table (cite the share it measures for per-file coverage copy and isolation; the fix is made whatever the share, and its speed-up is measured against that figure).
- `node_modules/@stryker-mutator/vitest-runner/dist/src/` (coverage collection), `stryker.config.vitest.mjs`.

## Deliverables

- An upstream issue/PR link (no network test), and a `pnpm patch` under `patches/` registered in `package.json` until it lands.
- `stryker.config.vitest.mjs` / `stryker.config.mjs`: `isolate: false` where the comparison allows it.
- `.reports/tsl/mutation-cost/coverage-copy-fix.md`: the equivalence comparison and the speed-up.

## Instructions

1. Write the fix; apply it as a pnpm patch.
2. At one commit, run one complete area per measured package with and without the fix; compare statuses per mutant key (T-P2-94).
3. Record the speed-up; state in the config comment that the comparison is re-run on every Stryker bump.

## Acceptance criteria

- [x] IDENTICAL mutant statuses at one commit over one complete area per measured package (tsir, front, translate), compared by mutant key; the comparison recorded
- [x] the speed-up is recorded in `.reports/tsl/mutation-cost/coverage-copy-fix.md`
- [x] the re-run-on-every-Stryker-bump rule is written beside the patch registration
- [x] `pnpm install --offline --frozen-lockfile` succeeds on a fresh worktree
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Other cost fixes (T-P2-104..106); any change to tests.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-103"; record D-15.

### 2026-12-03T13:40Z · wf39-impl-T-P2-103 · in-progress → review
- Did:
  - The pnpm patch `patches/@stryker-mutator__vitest-runner@10.1.1.patch` changes `dist/src/stryker-setup.js`, registered in `package.json` `pnpm.patchedDependencies`, with the lockfile updated. The patch makes two changes:
    1. A dry run stores only each file's own coverage (`takeMutantCoverage`, emptied in place, because the instrumenter captures the coverage object).
    2. A runtime-activated mutant is cleared in a file-level `afterAll`.
  - `stryker.config.vitest.mjs`: `ISOLATED_PACKAGES = []`, so no mutation run isolates files (translate was `true`). The comment states the re-run rule.
  - `patches/README.md` holds the rule and the upstream issue text.
  - `.reports/tsl/mutation-cost/coverage-copy-fix.md` holds the comparison and the speed-up.
  - New test `tests/stryker-coverage-copy.test.ts` (5 tests). It evaluates the installed setup file with stand-in hooks and starts no process. Not a spawning test.
- Acceptance:
  - IDENTICAL statuses: the baseline is the unpatched runner with `isolate: true`; the fixed side is the patched runner with the committed config. Both ran at the same `src` commit and were compared by T-P2-94 `mutantKey`.
    - translate `type-decls.ts`: 279/279 identical (218 K / 50 S / 11 NC).
    - tsir `groups.ts`: 108/108 identical (88 K / 12 S / 4 NC / 4 Timeout, all Hit limit).
    - front `write.ts`: 16/16 identical (12 K / 4 S).
    - Covering-test sets are identical by test name in all three areas.
    - Whole-package plans: translate 15,211/15,211 identical; front 26,955 identical in what each mutant runs; tsir 52/8,098 differ (see Open).
  - Speed-up recorded in `coverage-copy-fix.md`:
    - dry-run isolation overhead falls 87 % in translate, 60 % in front and 55 % in tsir;
    - translate area CPU 14,164 s → 12,349 s (−12.8 %), under different loads;
    - front's committed `isolate: false` dry run now completes at a peak worker RSS of 2.26 GB (it was out of heap at >14 GB).
  - The re-run rule is in `patches/README.md` and in the `ISOLATED_PACKAGES` comment. It is enforced by `tests/stryker-coverage-copy.test.ts` "is patched by a pnpm patch pinned to the installed runner version".
  - `pnpm install --offline --frozen-lockfile` on a fresh worktree at ec5c5fa8 → exit 0. The patch is applied, and the new test passes there (5/5).
  - `pnpm check` (§7 exception (a): `package.json`, `pnpm-lock.yaml`): the implementer's one run on ec5c5fa8 exits 0.
    - Only the 3 KNOWN-FAILURE `evaluate-decision.differential` tests fail: 3 failed, 14,649 passed of 14,652; 429/430 files.
    - `run-check: all steps passed`; baseline-only: yes. Load 20 to 30.
    - The reviewer's run is still due.
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → ok.
  - `node scripts/check-plan.mjs` → exit 0 (642 valid; the stale-tracker warning is expected on a branch).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → all steps passed.
  - `--step 10-plan-lint` → all steps passed.
  - `npx vitest run tests/stryker-coverage-copy.test.ts` → 5 passed.
  - `tests/stryker-lean-skip.test.ts` → 17 passed (in the full run).
  - No generator output changes, and no `packages/` file is touched, so no package suite or TSIR/Lean step applies.
- Implementer mutations (each applied to the installed setup file or to the config, then restored):
  - drop the runtime-activation `afterAll` → "a runtime-activated mutant is active in each file's tests only";
  - store `ns.mutantCoverage` itself → "each file's meta holds only its own hits" and "a file whose tests hit nothing";
  - replace the coverage object instead of emptying it in place → same two tests;
  - reset only `perTest` → same two tests;
  - reset only `static` → same two tests;
  - invert the `coverage === undefined` guard → same two tests;
  - `ISOLATED_PACKAGES = ["translate"]` → the two `stryker-lean-skip` config tests;
  - `isolate: true` for every package → the same two tests.
  - No survivors.
- Deviations, for the reviewer:
  1. **Scope (§6.3):** `tests/stryker-coverage-copy.test.ts` (the new regression test) and `tests/stryker-lean-skip.test.ts` (its `translate.isolate === true` assertion encodes the restriction this task lifts) were added to `touches` in commit f259f1f2. Out of scope says "any change to tests": I read it as the mutation-judging package tests (D-15: never sample, drop or weaken tests). No package test changed.
  2. **The patch has a second change.** The first patch alone gave 1 status difference in 279 (`type-decls.ts:39:57-39:76 ArrayDeclaration`: Killed with isolation, Survived without). The cause was a runtime-activated mutant that leaked into the next file's collection. The amended patch clears it, and the re-run is identical. This keeps the Goal (identical statuses) and D-15 clause 13.
  3. **Upstream link:** none was filed, because filing acts on a public repository. The issue text is ready in `patches/README.md` for the owner to file. The Deliverable's "upstream issue/PR link" is therefore open.
  4. **Area choice:** the areas are complete single files, not whole packages. A front file that extraction reaches is about 94 % static mutants, each running the whole suite: more than 5 h per side at the current load. So front uses `write.ts`, and the whole-package plan comparison covers front's static mutants. Both sides ran with the same raised time budget (`timeoutMS` 300000, `timeoutFactor` 5), because the committed 30 s budget at load 80 to 95 produced load-induced time-based Timeouts. The first attempt was abandoned for that reason.
- Open:
  - tsir's isolated and shared plans differ for 52 of 8,098 mutants (45 static flags; module-level values built once per worker). This predates this task: tsir was `isolate: false` on `main`, and the patch moves no coverage. A whole-tsir status comparison was stopped at 4,124/8,098 to save time, so whether any status changes is unmeasured. It bears on T-P2-111's tsir basis and is for the orchestrator.
  - Front's 45 source-text dry-run failures (T-P2-102, Finding 1(a)) remain uncovered by any task.

