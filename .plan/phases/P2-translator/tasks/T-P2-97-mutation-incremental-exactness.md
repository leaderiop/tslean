---
id: T-P2-97
title: "Incremental exactness wrapper: AST strict-inside-test-body reuse rule, sidecar and seed pruning"
phase: P2
lane: process
status: review
owner: wf45-impl-T-P2-97
claimed_at: "2026-12-11T11:14:06Z"
size: M
priority: normal
depends_on: [T-P2-96]
human_gate: null
touches:
  - "scripts/mutation-incremental.mjs"
  - "scripts/check-steps/65-mutation.mjs"
  - "stryker.config.gate.mjs"
  - "stryker.config.mjs"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-incremental.test.ts"
  - "tests/fixtures/mutation-incremental/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-97 — Incremental exactness wrapper

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 7. **§7 exception (a):** the diff touches `scripts/**` and a stryker config, so this is a solo merge with the implementer's one full check.

## Goal

Stryker's incremental mode is used only when reuse is provably exact: a sidecar records (base commit, input hash) beside `incremental.json`, and a wrapper either keeps the seed, prunes test files from it, or deletes it, by one mechanical rule.

## Why

Stryker 10.1.1 locates a test only by its start position and closes its range at the next test's start, so edits to a test file's prelude, helpers, imports, `vi.mock` calls, fixtures or describe-level hooks are attributed to no test, and `mutantCanBeReused` keeps stale kills. The adversarial review showed a weakened shared assertion helper would leave every mutant it used to kill marked Killed. Proposal B's rule (in-scope `src` changes allowed) was rejected as unsound. D-15 adopts one rule, enforced by code, never by agent judgement.

## Read first

- D-15 Decision 7 and Rejected; `incremental-differ.js` (`collectReusableTestInfo`, `closeLocations`), `mutantCanBeReused`.
- The input-hash function of T-P2-96 (`scripts/mutation-ledger.mjs`).

## Deliverables

- `scripts/mutation-incremental.mjs`: `decideReuse(base, head)` returning `keep`, `prune(testFiles)` or `cold`, and a sidecar writer/reader (`.reports/tmp/stryker/<pkg>/incremental.sidecar.json`: base commit, input hash).
- `stryker.config.mjs` / step 65 call the wrapper before any incremental run; `TSL_STRYKER_INCREMENTAL=1` without a valid decision runs cold.

## Instructions

1. Reuse from baseline B at head T is allowed only if all hold: B..T changes only the package's `*.test.ts` files; every changed hunk of every changed test file lies **strictly inside the body of a single `test()` or `it()` call**, found by a TypeScript-AST parse of both sides (not Stryker's start-to-next-start ranges); no test was added, removed or renamed outside that rule; every other hashed input (T-P2-96's input hash minus those test files) is identical.
2. A test file with **any** hunk outside a test body (module prelude, helpers, imports, `vi.mock`, fixtures, describe-level `beforeEach`/`beforeAll`/`afterEach` hooks) loses its `testFiles` entry from the seed, so every Killed mutant whose killers include a test in that file re-runs.
3. Any other input change deletes the seed (cold run). Resuming an interrupted run at an identical hash is allowed.

## Acceptance criteria

- [x] a weakened shared assertion helper in a test file forces re-runs of the mutants that file's tests killed — test
- [x] an edited describe-level `beforeEach` forces re-runs of the affected kills — test
- [x] each invalidating path class (package `src`, workspace-dependency `src`, test support, fixtures, vitest setup/config, stryker configs, skip list, register, lockfile, versions) forces a cold run — test per class
- [x] an in-body-only edit permits reuse — test
- [x] a resume at an identical hash permits reuse — test
- [x] `npx vitest run tests/mutation-incremental.test.ts tests/mutation-gate.test.ts` green
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- The ledger and verifier (T-P2-96); PR-mode selection (T-P2-66).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-97"; record D-15.

### 2026-12-11T12:10Z · wf45-impl-T-P2-97 · in-progress → review
- Did:
  - `scripts/mutation-incremental.mjs` (new): `decideReuse(base, head, { root, pkg, versions })` returns `keep`, `prune(testFiles)` or `cold`, each with a reason. Rule (D-15 decision 7): `keep` when T-P2-96's `inputHash` at head equals the sidecar's (a resume, checked first, so it holds even if the seed's commit is gone); otherwise the sidecar's hash must equal `inputHash` of its own commit at this run's Node/Stryker versions (else cold: a version changed), and every input path (`isInputPath`) in `git diff --no-renames B T` must be a modified (`M`) `packages/<pkg>/**/*.test.ts` outside `fixtures/` (else cold). Each modified test file is parsed on both sides with the TypeScript 7 API (`typescript/unstable/sync`, the same virtual-file-system pattern as `scripts/mutation-equivalents.mjs`): the interiors of the block bodies of the outermost `test`/`it` calls (modifier chains such as `it.skip`, and `test.each(rows)(…)`) are cut out, and the file counts as body-only when the text outside them is byte-equal on both sides, both sides parse, and no changed body holds a mock call. Any other change prunes the file. `pruneSeed` drops a pruned file's `testFiles` entry and every mutant whose `killedBy` names one of its tests. `prepareIncremental` decides, applies the decision to `.reports/tmp/stryker/<pkg>/incremental.json`, and writes the sidecar `incremental.sidecar.json` (`{ format: "tsl-mutation-incremental/1", package, commit, inputHash, scope, versions }`) for HEAD before Stryker runs. `incrementalOption` is the `stryker.config.mjs` hook.
  - `stryker.config.mjs`: `incremental: incrementalOption({ root, pkg, narrowed })`, `incrementalFile: incrementalPath(pkg)`. `TSL_STRYKER_INCREMENTAL=1` now always goes through the wrapper. Unset, nothing changes (`false`, and the wrapper is not called). `scripts/check-steps/65-mutation.mjs`: header comment only (step 65 runs Stryker through this config, so its incremental runs go through the wrapper too). `stryker.config.gate.mjs`: unchanged.
  - `tests/mutation-incremental.test.ts` (new, 29 tests) on a throwaway git copy of `tests/fixtures/mutation-incremental/repo/` (new; its test files are committed as `*.test.ts.fixture` so this repository's vitest does not collect them). Covers the AST rule, `decideReuse` on one plumbing commit per change class, `pruneSeed`, `prepareIncremental`, and 6 real Stryker runs (about 3 s each) that show the stale reuse and the fix. `tests/mutation-gate.test.ts`: 2 tests (`incremental` is false when unset; the config's option is the wrapper's, called with the package, its narrowing and the repository root, through `vi.doMock`).
  - `vitest.config.ts`: `tests/mutation-incremental.test.ts` added to `SPAWNING_TESTS` (it starts git, tsgo and Stryker). This is a membership-only change (§8), so `vitest.config.ts` is not in touches.
- Acceptance:
  - weakened shared helper: `decideReuse: … > a weakened shared assertion helper prunes that test file only` (exactly `prune([calc.test.ts])`). In the real Stryker runs, `a weakened shared assertion helper: Stryker alone keeps sign's kills; the wrapper re-runs them and they survive`: raw Stryker incremental reuses every line-4 kill as Killed; with the wrapper, line-4 mutants come back Survived. → pass
  - edited describe-level `beforeEach`: `an edited describe-level beforeEach prunes that test file`. Real Stryker: `if (value < low)` → `if (false)` is reused Killed raw and comes back `["Survived"]` with the wrapper. → pass
  - every invalidating class goes cold: `each invalidating path class forces a cold run`. Each class is committed beside an in-body test edit that alone would keep. Classes: package src, workspace-dependency src, test support, fixtures, vitest setup, vitest config, stryker config, stryker gate data, skip list, register (`.plan/mutation-equivalents.json`), lockfile, another package's test, an added test file, a deleted test file. Plus `a version change forces a cold run` (Stryker version and Node version). → pass
  - in-body-only edit: `an in-body-only edit keeps the seed` (one file; two files plus a mode-only change). Real Stryker: `keep`, `N of M mutant result(s) are reused` with N > 0, every status equal to the cold run's. → pass
  - resume at an identical hash: `a resume at an identical input hash keeps the seed` (same commit; a plan-only commit; a sidecar whose commit is gone but whose hash is equal) and `with a seed and the sidecar at HEAD keeps the seed (resume)`. → pass
  - `TMPDIR=$PWD/.tmp npx vitest run tests/mutation-incremental.test.ts tests/mutation-gate.test.ts` → exit 0, 2 files, 75 tests passed (final tree; also `tests/vitest-projects.test.ts` with them: 81 passed)
  - `pnpm check` exits 0: §7 exception (a) applies (the diff touches `scripts/**`). I ran the one full check at 3328b1f7, detached: exit file `0`, `run-check: all steps passed`. Vitest: 1 failed file / 458 passed, 3 failed tests / 15,371 passed, and the 3 failures are exactly the KNOWN-FAILURE `evaluate-decision.differential` tests. The new file passed in it: `✓ |spawning| tests/mutation-incremental.test.ts (29 tests) 27331ms`. Log: `<worktree>/.tmp/full-check.log`. **Box left unticked: the tick is the reviewer's, deferred to §9 step 5.**
- Cheap gates: `pnpm typecheck:packages` → exit 0 · `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0 · `node scripts/check-plan.mjs` → exit 0, 645 tasks valid (1 warning: stale tracker, by design on a branch) · no generator's output can change (no TSIR, corpus, digest or census input touched). Pre-review gate: no `packages/<pkg>` file is touched. Check-steps whose input the diff touches, one module at a time: 65-mutation → exit 0 (`consistent for tsir, front, translate`), 12-fixture-types → 0, 13-idiom-freeze → 0, 66-mutation-attestation → 0, 82-lean-seam → 0 (1772 files), 85-extract-callers → 0. Neighbouring suites that import `stryker.config.mjs` or the ledger: `npx vitest run tests/vitest-projects.test.ts tests/mutation-ledger.test.ts tests/mutation-enumerate.test.ts tests/mutation-equivalents.test.ts tests/mutation-gate.test.ts tests/mutation-incremental.test.ts` → exit 0, 166 passed.
- Tree: `d975d31f1d6d495d06729b187f0dd923359197f6` at 3328b1f7 (the handoff commit changes only this file); base a9e027a0 (main has moved since, to 4dbf047f, with plan and T-P2-53 commits only).
- Baseline-only: yes (the 3 known `evaluate-decision.differential` failures only).
- Probes (implementer mutations): my private script applied 39 + 10 mutations, each followed by `npx vitest run` of the killing file. Logs: `<worktree>/.tmp/mutations.log` and `.tmp/mutations2.log`. Every guard, branch and fallback was removed or inverted, and each mutation → killing test:
  - test-callee modifier chain dropped → `an equal text is same; an edit inside a block body …`
  - table call dropped → same test
  - any identifier counted as a test → `an edit to a helper, an import, a hook …`
  - any function arity → same test (the two-function `it("f", …)` case)
  - expression bodies counted → same test
  - `same` shortcut dropped → `an equal text is same …`
  - parse errors ignored → `a body edit that adds or removes a mock call, or leaves a side unparsable …`
  - outside text ignored → `an edit to a helper …` and `a weakened shared assertion helper prunes …`
  - mock-call check dropped → `a body edit that adds or removes a mock call …`
  - sidecar check dropped, and each field check (format, package, commit, hash, scope) dropped → `a missing, malformed or foreign sidecar …` (which asserts the exact reasons)
  - scope equality dropped → same test
  - identical-hash keep dropped → `a resume at an identical input hash keeps the seed`
  - recorded-hash check dropped → `a version change forces a cold run`
  - any file accepted as a test, or any status accepted → `each invalidating path class forces a cold run`
  - never prune → the helper and beforeEach prune tests
  - `isPackageTest` without the fixtures exclusion, or for any package → `only the package's own *.test.ts files …` and the class test
  - `pruneSeed` keeps killed mutants, keeps testFiles, or ignores absolute keys → the pruneSeed tests and `a seed to prune loses the file's tests and kills …`
  - `dirtyInputs` without the input filter, dirty tree ignored, or sidecar kept on a dirty tree → `with uncommitted input changes runs cold …`
  - no-seed branch dropped → `with no seed runs cold …`
  - seed kept on cold → `without a sidecar deletes the seed (cold)`
  - prune not applied → `a seed to prune loses …` and `an unparsable seed …`
  - no sidecar written → `with no seed runs cold and records HEAD …`
  - HEAD kept after an error → `an error after HEAD is read runs cold …`
  - option on for any value, or prepare skipped → `the option is false and touches nothing unless …`
  - `scopeOf` always full → `only the package's own … ` and the option test
  - config back to the plain env switch → `the incremental option is the wrapper's …` (mutation-gate)
  - Survivor: 1, argued equivalent: comparing only a prefix of the outside pieces, which was the earlier two-check form and is now a single `JSON.stringify` comparison. The prefix form differs only when the old file's last outside piece equals a later new piece that ends in a body's opening `{`, so the old file would have to end in `{`. That is a syntax error, and the parse-error guard refuses it first.
- Regenerated artifacts: none touched.
- Flakes: none. The new file passed on every unmutated run (5 targeted runs and the full check), at load 4 to 25.
- Evidence: the test file's real Stryker runs (no committed evidence; `.reports/tmp/` is never evidence, §8).
- Deviations (each keeps the Goal and D-15 decision 7, and errs toward cold or prune; for the reviewer to accept or reject):
  1. The sidecar also records the mutate scope (`"full"` or the `TSL_STRYKER_MUTATE` entries), and a different scope forces a cold run. Reason: Stryker carries an out-of-scope seed mutant over with no test check at all (`incremental-differ.js`, "old mutants that didn't run this time around"), so an in-body edit plus a change of narrowing would carry a stale kill over.
  2. The sidecar for HEAD is written *before* Stryker runs, once the decision has been applied. Reason: Stryker overwrites the seed with a partial report on an interrupt, so the seed file is then a report at HEAD. Recording HEAD before the run keeps a resume exact. Skeleton equality is transitive, so a seed that was kept or pruned at HEAD stays a sound seed for HEAD.
  3. A working tree with uncommitted input changes (untracked files included) forces a cold run and leaves no sidecar. Stryker mutates the working tree, which no commit names.
  4. An added or deleted test file forces a cold run rather than a prune. "No test was added or removed outside that rule", and a pruned seed has no entry to remove for a new file.
  5. A changed test body that holds `.mock(` / `.doMock(` / `.unmock(` / `.doUnmock(` / `.hoisted(` counts as outside (prune), because vitest may hoist such a call out of the body. So does a test whose callee is not `test`/`it` or a chain on them (`test.extend` aliases), a test with an expression body, a test with two function arguments, and a side that fails to parse.
  6. Pruning drops the pruned file's `testFiles` entry, as Instruction 2 says, and also every seed mutant whose `killedBy` names one of its tests. Removing the entry alone would let a mutant also listed as killed by a test in an unchanged file be reused. That reuse would be sound, but the acceptance asks that the mutants the file's tests killed re-run.
  7. The wrapper call lives in `stryker.config.mjs`, the one path every incremental run takes, step 65's included. Step 65 gets a header comment only. The ledger and enumeration workers already delete `TSL_STRYKER_INCREMENTAL`, so they never call it.
- Open: none filed. Risk: the AST rule recognises only `test`/`it` (and chains on them); a suite that defines tests through another name gets prune on every edit (conservative, never unsound).
- Next: reviewer §9. This is §7 exception (a), so the reviewer runs solo: the full gate once, ticks the `pnpm check` box, and merges alone. The real Stryker runs in `tests/mutation-incremental.test.ts` take about 25 s; they are in-process children (`node …/stryker.js`), not `exec stryker run`, like `tests/mutation-ledger.test.ts`.

