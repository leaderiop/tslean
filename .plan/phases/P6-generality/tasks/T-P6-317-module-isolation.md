---
id: T-P6-317
title: "One module that Lean rejects sets its whole library to 0 in the score and fails `verify`"
phase: P6
lane: translate
status: done
owner: wf200-impl-T-P6-317
claimed_at: 2026-12-27T00:49Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/pipeline/module-builds.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/tsl-c3.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/test/module-isolation.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/fixtures/lean/project-broken-proof.scenario.json"
  - "spec/components/013-tsl-report.md"
  - ".plan/KPI-GATES.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-426                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-317 — One module that Lean rejects sets its whole library to 0 in the score and fails `verify`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A module Lean rejects, and the modules that import it, are reported as not built; every other module keeps its result.

## Why
std-semver, rewritten by hand into supported forms, extracted 77 values and then scored 0 of 90 for one type mismatch.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/pipeline/verify.ts`
- `packages/cli/src/tsl-c3.ts`
- `packages/cli/src/lean/workspace.ts`

## Instructions
1. Build the generated modules so that one failure does not stop its siblings, and read the result per module.
2. A rejected module is still a defect of the translator: `verify` names it, with the Lean error at the TypeScript line, and its exit code stays non-zero.
3. The score counts the declarations of the built modules and lists the rejected ones.

## Acceptance criteria
- [x] a fixture library with one bad module reports the other modules as built, and the importers of the bad one as not built
- [x] `npx vitest run packages/cli/test/module-isolation.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T01:01Z · wf200-impl-T-P6-317 · in-progress → review
- Did: the change drafted by wf194, applied to main at 8c5b9d42a, after T-P6-293 released EL-COMP-013.
  - `pipeline/module-builds.ts` (new): after a failed `lake build` of the library, the modules Lean rejected and their importers are taken out and `lake build` is asked for exactly the rest, until it exits 0. `built` is always that answer: never the absence of an error, never an old `.olean`. No answer: `not-determined`, as before.
  - `pipeline/verify.ts`, `lean/introspect.ts`: the declarations of the built modules are read from the environment of those modules only. The step and the verdict still fail, audit and theorems stay skipped, no theorem is claimed.
  - `pipeline/locate.ts`: a target `lake` lists as failed with no located error (Lean crashed) is a failure by name; the errors of another module hid it.
  - `commands/verify.ts`, `claims.ts`: the row value `not-built`, and the invariants of a document that has it. `tsl-c3.ts`: the score lists the modules not built.
  - EL-COMP-013 1.29, `spec/README.md` 1.430, KPI-GATES (CCR-EL-426).
- Acceptance:
  - `npx vitest run --maxWorkers=4` on 28 files (`module-isolation`, the other CLI tests that reach a changed module, `unsound-programs`, `false-theorems`, `census-generality`, `tsl-census-e2e`, `id-grammar-callers`, `vitest-projects`, `suite-record`) → exit 1: 25 files passed, 3 failed; 847 tests passed, 2 failed, 45 skipped. `module-isolation`, `unsound-programs` and `false-theorems` are among the passed. The failures:
    - `drt-gate` (suite setup) and `verify-project` (first row): the `.lake` copied from the primary checkout was older than main, and the tests built the library at the same time (`clang` exit 135, `TsLean.Map: no such file`). After one `lake build TsLean TsLeanCorpus TsLeanProofs tsl-oracle`, both files → exit 0, 53 passed.
    - `suite-record`, "no source, test or fixture of a package names .plan/": two lines of `packages/front/test/type-arguments-inferred-once.test.ts` (`short!.plan`, `long!.plan`), a file of main this branch does not touch.
  - Red before: the test file on the sources of main (with `module-builds.ts` beside them, its two imports from `locate.ts` stubbed, so that it loads) → exit 1, 17 failed, 3 passed.
  - exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-317`, `check-registries`, `check-links`, `check-ccr`, `tsl-census --corpus generality --check`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`.
  - `run-check.mjs --step` 10, 11, 12, 60, 70, 74, 82, 83, 84, 85 → exit 3 (its pass).
  - `pnpm check`: deferred to the sentinel (§9.2). Package suites: the reviewer's.
- Tree: 27749f9fe288517705a3f8d2731ea1fa925546a6 (before this entry); base 8c5b9d42a
- Baseline-only: no
- Probes: 51 mutants of the changed rules, all killed.
  - 15 run here: every one of `pipeline/verify.ts` and `commands/verify.ts`. They include the 5 that survived in wf194's first run, now killed by rows added since: `v dedupe`, `v other library`, `v names filter` → "a passing build of the proofs does not make a rejected module built"; `r status undefined`, `r pass` → "the assembler calls nothing built on a failed build without an answer per module".
  - 36 of the other files were killed in wf194's run on the draft and not run again: `git diff` shows the same code, and those files are older than the end of that run.
- Neighbours checked: a proof that fails leaves the modules built; a crash without a position; a rejected shared module (`External`, `Shapes`); a failure outside the program; an old `.olean`; an import cycle never reaches the build (`TSL-E511`), so the walk over the imports ends.
- Regenerated artifacts: unchanged. In the committed generality census every translated declaration is built, so no number moves.
- Flakes: none by load; see the stale `.lake` above.
- Deviations:
  1. `touches` narrowed and extended in the claim commit: `lean/workspace.ts` and the fixture files are not needed (the test writes its program); the report, its invariants and the introspection are.
  2. No fixture directory, so no row in `fixtures/README.md`.
- Open: main fails `suite-record` as said above; it belongs to the sentinel (§9.2 rule 5).
- Next: before the CLI suite in a worktree with a copied `.lake`, build the library once.

### 2026-12-27T02:04Z · wf200-rev-T-P6-317 · review → done
- Verdict: approved (§9.2, merged on the gate below).
- Did: rebased onto main. One conflict, the Change History cell of `spec/README.md`: both entries kept, this one is revision 1.431 (the entry above says 1.430). One test row added, see Probes.
- Acceptance (on the rebased tree, after `lake build TsLean TsLeanCorpus TsLeanProofs tsl-oracle`):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/cli` → exit 0, 1083 passed, 56 files, record dd36cfdda9b373f1. It holds `module-isolation`, the digest test of `verify.test.ts`, `pipeline` and `scale-bound`.
  - `npx vitest run` on `unsound-programs`, `false-theorems`, `census-generality`, `census-generality-fresh`, `tsl-census-e2e`, `id-grammar-callers` → exit 0, 98 passed.
  - the guards (`tests/*guard*`, `packages/*/test/*guard*`) → exit 0, 273 passed; the 8 files the wave names (`vitest-projects`, `mutation-scope`, ...) → exit 0, 314 passed.
  - exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-317`, `check-registries`, `check-links`, `check-ccr`, `tsl-census --corpus generality --check`, and `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-tokens`; the 17 static steps of §9.2 rule 3 (with `TSL_PARTIAL_OK=1`).
  - `pnpm check`: deferred to the sentinel (§9.2). No full check was run.
- Tree: 26db6fae9a3894795489ec375f1081f92a06e021 (before this entry); base e95feb49b. The commits of main after that base change only `.plan/`.
- Baseline-only: no failure was seen.
- Probes:
  - 31 mutants of my own on `module-builds`, `pipeline/verify`, `target`, `locate`, `commands/verify`, `claims`, `tsl-c3`, against `module-isolation`, `claims`, `report`, `pipeline`: 30 killed. The survivor (`graph.has(name)` dropped in `reject`) gives the same answer after one more `lake build`; the added row, "a failure only of a module outside the program is no reason to ask the same build again", kills it.
  - 12 runs of `verify --project` with real `lake` on a program with nested modules, a re-export and a type-only import: a type error; a crash (exit 134); both in two modules; a Lean file that is gone; a shared module rejected; an unknown import; two modules whose names clash only in the root; five proof files (bad own import, the same beside a crash, foreign import, broken header, import of the rejected module). In each the built and not-built rows are right or `not-determined` (the clash), the exit code is 1, no theorem is claimed, and the document passes `validateReport` and `claimInvariants`.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations of the implementer: 1 to 2 accepted (`touches` on main agree; the program is written by the test, so there is no fixture to register). The wait for T-P6-293 and the removal of the draft worktree change nothing in the tree.
- Open: `failedTargets` stops at a target whose label has a space. `lake` prints one, `job computation`, when a generated file is gone from the workspace during the run; the first failure message is then the tail of the output. The rows stay right, because the further build names the modules. `verify` writes those files itself, so no program reaches it.
